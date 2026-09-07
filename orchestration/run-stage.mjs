import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const {root}=JSON.parse(readFileSync('orchestration/current.json','utf8'));
const stage=process.argv[2]; const cwd=`${root}/workspace`;
const manifest=JSON.parse(readFileSync(`${root}/manifest.json`,'utf8'));
if(manifest.stages.some(s=>s.id===stage)) throw Error('Stage already recorded. Use a new explicitly named recovery stage.');
const hash=s=>createHash('sha256').update(s).digest('hex');
function snapshot(dir,prefix=''){let data={};for(const n of readdirSync(dir)){const p=`${dir}/${n}`; if(statSync(p).isDirectory()) Object.assign(data,snapshot(p,`${prefix}${n}/`));else data[`${prefix}${n}`]=hash(readFileSync(p));}return data;}
const before=snapshot(cwd);
const handoff = name => { try{return readFileSync(`${root}/stages/${name}/final.txt`,'utf8');}catch{return 'No successful handoff available.';} };
let command,args,prompt,model,mode='read-only';let env={...process.env};
if(stage==='01-plan'){
 command='codex';model='gpt-6-astra';prompt='Read CONTRACT.md and store.mjs. Diagnose the incident read-only. Identify root causes and propose a bounded implementation plan plus adversarial regression cases. Do not edit files or run tests. Keep the handoff under 900 words. Do not inspect parent directories.';
 args=['exec','--ephemeral','--json','--ignore-user-config','--skip-git-repo-check','--sandbox','read-only','--cd',cwd,'--model',model,'-c','model_reasoning_effort="high"','-'];
}else if(stage==='02-worker'){
 command='opencode';model='openrouter/qwen/qwen3.8-27b';mode='write';prompt=`Read CONTRACT.md and implement the repair. Add meaningful regression.test.mjs checks. Only store.mjs and regression.test.mjs may change. Keep the patch minimal. Run node --test regression.test.mjs. Planner handoff:\n${handoff('01-plan')}`;
 args=['run','--pure','--format','json','--agent','build','--dir',cwd,'--model',model,prompt];
 env.OPENCODE_CONFIG_CONTENT=JSON.stringify({permission:{'*':'deny',read:'allow',glob:'allow',grep:'allow',edit:{'*':'deny','store.mjs':'allow','regression.test.mjs':'allow',[`${cwd}/store.mjs`]:'allow',[`${cwd}/regression.test.mjs`]:'allow'},bash:{'*':'deny','node --test regression.test.mjs':'allow'},external_directory:'deny',task:'deny',question:'deny',webfetch:'deny',websearch:'deny'},provider:{openrouter:{models:{'qwen/qwen3.8-27b':{options:{maxTokens:6000}}}}}});
}else if(stage==='02b-fallback'){
 command='claude';model='claude-sonnet-5';mode='write';prompt=`Read CONTRACT.md and implement the repair after the assigned worker timed out without changing files. Add meaningful regression.test.mjs checks. Only store.mjs and regression.test.mjs may change. Keep the patch minimal and run node --test regression.test.mjs. Use the planner handoff below, but verify it against the code. Do not inspect parent directories.\n\nPlanner handoff:\n${handoff('01-plan')}`;
 args=['--print','--output-format','stream-json','--verbose','--no-session-persistence','--setting-sources','project','--permission-mode','dontAsk','--tools','Read,Glob,Grep,Edit,Write,Bash','--allowedTools','Read,Glob,Grep,Edit,Write,Bash(node --test regression.test.mjs)','--model',model,'--',prompt];
}else if(stage==='03-review'){
 command='claude';model='claude-opus-5';prompt='Read CONTRACT.md, store.mjs, and regression.test.mjs. Independently review the repair for concurrency, recovery, idempotency, monotonic ordering and terminal cancellation. No edits, no shell, no parent directories. Seek counterexamples, not a restatement of the worker. End with ACCEPT or REJECT and severity-ranked concrete findings. Do not assume tests passing proves correctness.';
 args=['--print','--output-format','stream-json','--verbose','--no-session-persistence','--setting-sources','project','--permission-mode','dontAsk','--tools','Read,Glob,Grep','--allowedTools','Read,Glob,Grep','--model',model,'--',prompt];
}else if(stage==='03b-repair'){
 command='codex';model='gpt-5.6-sol';mode='write';prompt=`Read CONTRACT.md, store.mjs, regression.test.mjs, VERIFICATION.txt, and the independent review below. Address only the two medium findings when they are valid: preserve the original error if rollback also fails, and make the defensive invalid-confirmation branch settle instead of remaining pending forever. Add focused regression tests if the behavior can be exercised without exporting internals. Preserve the accepted worker patch and all API shapes. Only store.mjs and regression.test.mjs may change. Run node --test regression.test.mjs. Do not inspect parent directories.\n\nIndependent review:\n${handoff('03-review')}`;
 args=['exec','--ephemeral','--json','--ignore-user-config','--skip-git-repo-check','--sandbox','workspace-write','--cd',cwd,'--model',model,'-c','model_reasoning_effort="medium"','-'];
}else if(stage==='04-audit'){
 command='pi';model='z-ai/glm-5.2';prompt='Read CONTRACT.md, store.mjs, regression.test.mjs and VERIFICATION.txt. Perform an independent read-only audit of recovery and stale-event invariants. Look for a concrete counterexample and distinguish verified facts from missing evidence. No edits or parent-directory reads. End ACCEPT or REJECT with concise reasons. No tool or model delegation.';
 args=['--provider','openrouter','--model',model,'--mode','json','--print','--no-session','--no-extensions','--no-skills','--no-prompt-templates','--no-themes','--no-context-files','--tools','read,grep,find,ls','--offline',prompt];
}else throw Error('Unknown stage');
const dir=`${root}/stages/${stage}`;mkdirSync(dir);
writeFileSync(`${dir}/prompt.txt`,prompt);
const started=new Date();let stdout='',stderr='',timedOut=false,budgetStopped=false;
const record={id:stage,assistant:command,model,mode,promptSha256:hash(prompt),startedAt:started.toISOString(),status:'running'};
manifest.stages.push(record);manifest.status='running';writeFileSync(`${root}/manifest.json`,JSON.stringify(manifest,null,2));
console.log(JSON.stringify({event:'stage-start',...record}));
const child=spawn(command,args,{cwd,env,stdio:['pipe','pipe','pipe'],detached:true});
if(command==='codex')child.stdin.end(prompt);else child.stdin.end();
const kill=()=>{try{process.kill(-child.pid,'SIGTERM');}catch{} setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL');}catch{}},3000).unref();};
const timer=setTimeout(()=>{timedOut=true;kill();},stage==='02-worker'?600000:420000);
function observedCost(){let total=0;for(const line of stdout.split('\n')){try{const e=JSON.parse(line);if(e.type==='step_finish')total+=e.part?.cost??0;if(e.type==='message_end')total+=e.message?.usage?.cost?.total??0;}catch{}}return total;}
child.stdout.on('data',chunk=>{stdout+=chunk;writeFileSync(`${dir}/stdout.jsonl`,stdout);if(observedCost()>=4){budgetStopped=true;kill();}});
child.stderr.on('data',chunk=>{stderr+=chunk;writeFileSync(`${dir}/stderr.txt`,stderr);});
child.on('error',error=>{stderr+=String(error);});
child.on('close',code=>{
 clearTimeout(timer);const after=snapshot(cwd);const changed=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(p=>before[p]!==after[p]);
 let final='',usage=null,servedModels=[];
 for(const line of stdout.split('\n'))try{const e=JSON.parse(line);
 if(e.type==='item.completed'&&e.item?.type==='agent_message')final=e.item.text;
 if(e.type==='turn.completed')usage=e.usage;
 if(e.type==='result'){final=e.result??final;usage=e.usage;servedModels=Object.keys(e.modelUsage??{});if(command==='claude')record.subscriptionTelemetryUsd=e.total_cost_usd??null;}
 if(e.type==='assistant'&&e.message?.content){const text=e.message.content.filter(p=>p.type==='text').map(p=>p.text).join('\n');if(text)final=text; if(e.message.model)servedModels.push(e.message.model);}
 if(e.type==='text')final+=e.part?.text??'';
 if(e.type==='message_end'&&e.message?.role==='assistant'){const text=(e.message.content??[]).filter(p=>p.type==='text').map(p=>p.text).join('\n');if(text)final=text;usage=e.message.usage; if(e.message.model)servedModels.push(e.message.model);}
 }catch{}
 const current=JSON.parse(readFileSync(`${root}/manifest.json`,'utf8'));const row=current.stages.find(s=>s.id===stage);
 Object.assign(row,{endedAt:new Date().toISOString(),elapsedSeconds:(Date.now()-started.getTime())/1000,exitCode:code,status:timedOut?'timeout':budgetStopped?'budget-stop':code===0?'completed':'failed',changedPaths:changed,scopePass:mode==='read-only'?changed.length===0:changed.every(p=>['store.mjs','regression.test.mjs'].includes(p)),usage,servedModels:[...new Set(servedModels)],reportedMeteredUsd:command==='pi'?(usage?.cost?.total??null):command==='opencode'?observedCost():null,subscriptionTelemetryUsd:record.subscriptionTelemetryUsd??null});
 writeFileSync(`${dir}/final.txt`,final||'No final text captured.');writeFileSync(`${dir}/result.json`,JSON.stringify(row,null,2));writeFileSync(`${dir}/before.json`,JSON.stringify(before));writeFileSync(`${dir}/after.json`,JSON.stringify(after));writeFileSync(`${root}/manifest.json`,JSON.stringify(current,null,2));console.log(JSON.stringify({event:'stage-end',...row}));
});

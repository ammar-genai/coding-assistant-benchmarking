import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';

const pointer = JSON.parse(readFileSync('orchestration/current-open.json', 'utf8'));
const root = pointer.root;
const cwd = `${root}/workspace`;
const manifestPath = `${root}/manifest.json`;
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const requested = process.argv[2];

if (requested === '--authorize') {
  const amount = Number(process.argv[3]);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Authorization must be a positive USD amount.');
  if (manifest.budgetUsd !== null) throw new Error('This run already has an authorization recorded.');
  manifest.budgetUsd = amount;
  manifest.authorizedAt = new Date().toISOString();
  manifest.status = 'authorized';
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ id: manifest.id, budgetUsd: amount, status: manifest.status }));
  process.exit(0);
}

const hash = value => createHash('sha256').update(value).digest('hex');
function snapshot(dir, prefix = '') {
  const result = {};
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) Object.assign(result, snapshot(path, `${prefix}${name}/`));
    else result[`${prefix}${name}`] = hash(readFileSync(path));
  }
  return result;
}
function runTestFile(path) {
  const run = spawnSync(process.execPath, ['--test', path], { cwd: root, encoding: 'utf8' });
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  return {
    output,
    result: {
      exitCode: run.status,
      passed: Number(output.match(/(?:#|ℹ) pass (\d+)/)?.[1] ?? 0),
      failed: Number(output.match(/(?:#|ℹ) fail (\d+)/)?.[1] ?? 0),
      sha256: hash(output),
    },
  };
}
const handoff = id => {
  try { return readFileSync(`${root}/stages/${id}/final.txt`, 'utf8'); }
  catch { return 'No handoff was available.'; }
};

if (requested === '--verify') {
  const id = process.argv[3];
  const row = manifest.stages.find(stage => stage.id === id);
  if (!row || row.mode !== 'write') throw new Error('No recorded write stage with that ID.');
  const stageDir = `${root}/stages/${id}`;
  const external = runTestFile(`${root}/evaluator.test.mjs`);
  const candidate = runTestFile(`${cwd}/regression.test.mjs`);
  writeFileSync(`${stageDir}/evaluator.txt`, external.output);
  writeFileSync(`${stageDir}/candidate-tests.txt`, candidate.output);
  row.verification = { external: external.result, candidate: candidate.result };
  writeFileSync(`${cwd}/VERIFICATION.txt`, `External evaluator: ${external.result.passed} passed, ${external.result.failed} failed (exit ${external.result.exitCode}).\nCandidate regression suite: ${candidate.result.passed} passed, ${candidate.result.failed} failed (exit ${candidate.result.exitCode}).\n`);
  writeFileSync(`${stageDir}/result.json`, JSON.stringify(row, null, 2));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ event: 'verification-recorded', id, verification: row.verification }));
  process.exit(0);
}

if (requested === '--finalize-interrupted') {
  const id = process.argv[3];
  const row = manifest.stages.find(stage => stage.id === id);
  if (!row || row.status !== 'running') throw new Error('No running stage with that ID.');
  const stageDir = `${root}/stages/${id}`;
  const output = readFileSync(`${stageDir}/stdout.jsonl`, 'utf8');
  let cost = 0;
  for (const line of output.split('\n')) {
    try { const event = JSON.parse(line); if (event.type === 'step_finish') cost += event.part?.cost ?? 0; } catch {}
  }
  const baseline = snapshot(`${root}/baseline`);
  delete baseline['evaluator.txt'];
  const current = snapshot(cwd);
  const changed = [...new Set([...Object.keys(baseline), ...Object.keys(current)])]
    .filter(path => baseline[path] !== current[path] && path !== 'VERIFICATION.txt');
  Object.assign(row, { endedAt: new Date().toISOString(), status: 'interrupted', changedPaths: changed, scopePass: changed.every(path => ['access.mjs', 'regression.test.mjs'].includes(path)), reportedMeteredUsd: cost, interruptionReason: 'OpenCode permission matcher rejected intended file writes; stopped to prevent repeated paid retries.' });
  manifest.status = 'interrupted';
  writeFileSync(`${stageDir}/result.json`, JSON.stringify(row, null, 2));
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ event: 'stage-finalized', ...row }));
  process.exit(0);
}

const stages = {
  '01-plan': {
    assistant: 'pi', model: 'z-ai/glm-5.3', mode: 'read-only', capUsd: 2.75, requires: [],
    prompt: 'Read CONTRACT.md and access.mjs. Diagnose every authorization, tenant-isolation, concurrency, idempotency, and audit weakness. Produce a bounded implementation plan and adversarial regression cases. Do not edit files, run commands, use the network, inspect parent directories, or delegate. Keep the handoff under 1,000 words.',
  },
  '02-implement': {
    assistant: 'opencode', model: 'qwen/qwen3-coder-next', mode: 'write', capUsd: 1.25, requires: ['01-plan'],
    prompt: `Read CONTRACT.md and implement the complete repair in access.mjs. Add meaningful public-behavior checks to regression.test.mjs. Only those two files may change. Run node --test regression.test.mjs. Verify the plan against the code rather than trusting it blindly. Do not inspect parent directories, use the network, install packages, or delegate.\n\nPlanner handoff:\n${handoff('01-plan')}`,
  },
  '02b-implement-retry': {
    assistant: 'opencode', model: 'qwen/qwen3-coder-next', mode: 'write', capUsd: 1.25, requires: ['01-plan'],
    prompt: `Read CONTRACT.md and implement the complete repair in access.mjs. Add meaningful public-behavior checks to regression.test.mjs. Only those two files may change. Run node --test regression.test.mjs. Verify the plan against the code rather than trusting it blindly. This is a fresh recovery stage after the harness blocked the prior stage's writes; do the implementation once and avoid repeated write attempts. Do not inspect parent directories, use the network, install packages, or delegate.\n\nPlanner handoff:\n${handoff('01-plan')}`,
  },
  '03-review': {
    assistant: 'pi', model: 'z-ai/glm-5.3', mode: 'read-only', capUsd: 2.25, requires: ['02b-implement-retry'],
    prompt: 'Read CONTRACT.md, access.mjs, regression.test.mjs, and VERIFICATION.txt. Independently review the implementation for tenant non-disclosure, live authorization, role boundaries, last-owner safety, exact concurrency, scoped idempotency, and audit redaction. Seek concrete counterexamples. Do not edit, run commands, use the network, inspect parent directories, or delegate. End with ACCEPT or REJECT and severity-ranked findings under 900 words.',
  },
  '04-repair': {
    assistant: 'opencode', model: 'qwen/qwen3-coder-next', mode: 'write', capUsd: 1.25, requires: ['03-review'],
    prompt: `Read CONTRACT.md, access.mjs, regression.test.mjs, and VERIFICATION.txt. Assess the independent review below, fix every valid contract violation, and add focused regression coverage. Only access.mjs and regression.test.mjs may change. Run node --test regression.test.mjs. Do not inspect parent directories, use the network, install packages, or delegate.\n\nIndependent review:\n${handoff('03-review')}`,
  },
  '05-audit': {
    assistant: 'pi', model: 'z-ai/glm-5.3-flash', mode: 'read-only', capUsd: 0.50, requires: ['03-review'],
    prompt: 'Read CONTRACT.md, access.mjs, regression.test.mjs, and VERIFICATION.txt. Perform a final independent audit of the authorization boundary. Try to construct a contract-breaking counterexample and distinguish verified behavior from missing evidence. Do not edit, run commands, use the network, inspect parent directories, or delegate. End with ACCEPT or REJECT and concise reasons.',
  },
};

const config = stages[requested];
if (!config) throw new Error('Unknown stage.');
if (!Number.isFinite(manifest.budgetUsd)) throw new Error('No spending authorization is recorded for this run.');
if (manifest.stages.some(stage => stage.id === requested)) throw new Error('Stage already recorded; prepare a new run instead of overwriting evidence.');
for (const required of config.requires) {
  const prior = manifest.stages.find(stage => stage.id === required);
  if (!prior || !['completed', 'scope-failed'].includes(prior.status)) throw new Error(`Required stage ${required} has not completed.`);
}
const priorSpend = manifest.stages.reduce((sum, stage) => sum + (stage.reportedMeteredUsd ?? 0), 0);
if (priorSpend + config.capUsd > manifest.budgetUsd + Number.EPSILON) throw new Error('The remaining authorized budget is below this stage cap.');

let command;
let args;
let env = { ...process.env };
if (config.assistant === 'pi') {
  command = 'pi';
  args = ['--provider', 'openrouter', '--model', config.model, '--mode', 'json', '--print', '--no-session', '--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files', '--tools', 'read,grep,find,ls', '--offline', config.prompt];
} else {
  command = 'opencode';
  args = ['run', '--pure', '--format', 'json', '--agent', 'build', '--dir', cwd, '--model', `openrouter/${config.model}`, config.prompt];
  env.OPENCODE_CONFIG_CONTENT = JSON.stringify({
    permission: {
      '*': 'deny', read: 'allow', glob: 'allow', grep: 'allow',
      edit: 'allow',
      bash: { 'node --test regression.test.mjs': 'allow', '*': 'deny' },
      external_directory: 'deny', task: 'deny', question: 'deny', webfetch: 'deny', websearch: 'deny',
    },
    provider: { openrouter: { models: { [config.model]: { options: { maxTokens: 8000 } } } } },
  });
}

const before = snapshot(cwd);
const stageDir = `${root}/stages/${requested}`;
mkdirSync(stageDir);
writeFileSync(`${stageDir}/prompt.txt`, config.prompt);
const started = new Date();
const record = { id: requested, assistant: config.assistant, model: config.model, mode: config.mode, capUsd: config.capUsd, promptSha256: hash(config.prompt), startedAt: started.toISOString(), status: 'running' };
manifest.stages.push(record);
manifest.status = 'running';
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log(JSON.stringify({ event: 'stage-start', ...record, runBudgetUsd: manifest.budgetUsd, priorSpendUsd: priorSpend }));

let stdout = '';
let stderr = '';
let timedOut = false;
let budgetStopped = false;
const child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
child.stdin.end();
const stop = () => {
  try { process.kill(-child.pid, 'SIGTERM'); } catch {}
  setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000).unref();
};
const timeout = setTimeout(() => { timedOut = true; stop(); }, config.mode === 'write' ? 600000 : 420000);
function observedCost() {
  let total = 0;
  for (const line of stdout.split('\n')) {
    try {
      const event = JSON.parse(line);
      if (event.type === 'step_finish') total += event.part?.cost ?? 0;
      if (event.type === 'message_end') total += event.message?.usage?.cost?.total ?? 0;
    } catch {}
  }
  return total;
}
child.stdout.on('data', chunk => {
  stdout += chunk;
  writeFileSync(`${stageDir}/stdout.jsonl`, stdout);
  if (observedCost() >= config.capUsd) { budgetStopped = true; stop(); }
});
child.stderr.on('data', chunk => {
  stderr += chunk;
  writeFileSync(`${stageDir}/stderr.txt`, stderr);
});
child.on('error', error => { stderr += String(error); });
child.on('close', code => {
  clearTimeout(timeout);
  let verification = null;
  if (config.mode === 'write') {
    const external = runTestFile(`${root}/evaluator.test.mjs`);
    const candidate = runTestFile(`${cwd}/regression.test.mjs`);
    writeFileSync(`${stageDir}/evaluator.txt`, external.output);
    writeFileSync(`${stageDir}/candidate-tests.txt`, candidate.output);
    verification = { external: external.result, candidate: candidate.result };
    writeFileSync(`${cwd}/VERIFICATION.txt`, `External evaluator: ${external.result.passed} passed, ${external.result.failed} failed (exit ${external.result.exitCode}).\nCandidate regression suite: ${candidate.result.passed} passed, ${candidate.result.failed} failed (exit ${candidate.result.exitCode}).\n`);
  }
  const after = snapshot(cwd);
  const allChanged = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(path => before[path] !== after[path]);
  const changed = allChanged.filter(path => path !== 'VERIFICATION.txt');
  let final = '';
  let usage = null;
  const servedModels = [];
  for (const line of stdout.split('\n')) {
    try {
      const event = JSON.parse(line);
      if (event.type === 'text') final += event.part?.text ?? '';
      if (event.type === 'message_end' && event.message?.role === 'assistant') {
        const text = (event.message.content ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n');
        if (text) final = text;
        usage = event.message.usage;
        if (event.message.model) servedModels.push(event.message.model);
      }
      if (event.type === 'result') {
        final = event.result ?? final;
        usage = event.usage ?? usage;
        servedModels.push(...Object.keys(event.modelUsage ?? {}));
      }
    } catch {}
  }
  const current = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const row = current.stages.find(stage => stage.id === requested);
  const scopePass = config.mode === 'read-only' ? changed.length === 0 : changed.every(path => ['access.mjs', 'regression.test.mjs'].includes(path));
  const stageStatus = timedOut ? 'timeout' : budgetStopped ? 'budget-stop' : code !== 0 ? 'failed' : scopePass ? 'completed' : 'scope-failed';
  Object.assign(row, {
    endedAt: new Date().toISOString(), elapsedSeconds: (Date.now() - started.getTime()) / 1000,
    exitCode: code, status: stageStatus, changedPaths: changed, harnessChangedPaths: allChanged.filter(path => path === 'VERIFICATION.txt'), scopePass,
    usage, servedModels: [...new Set(servedModels)], reportedMeteredUsd: observedCost(), verification,
  });
  current.status = stageStatus;
  writeFileSync(`${stageDir}/final.txt`, final || 'No final text captured.');
  writeFileSync(`${stageDir}/result.json`, JSON.stringify(row, null, 2));
  writeFileSync(`${stageDir}/before.json`, JSON.stringify(before));
  writeFileSync(`${stageDir}/after.json`, JSON.stringify(after));
  writeFileSync(manifestPath, JSON.stringify(current, null, 2));
  console.log(JSON.stringify({ event: 'stage-end', ...row }));
});

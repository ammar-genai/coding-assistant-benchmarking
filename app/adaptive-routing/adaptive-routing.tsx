'use client';
import { useMemo, useState } from 'react';
import { openWeightRun, Policy, routeTask, tasks } from './router';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const path = (value:string) => `${basePath}${value}`;
const policies: {id:Policy; label:string; note:string}[] = [
  {id:'economy',label:'Economy',note:'Try the smallest credible route first.'},
  {id:'balanced',label:'Balanced',note:'Add independent challenge where it pays.'},
  {id:'assurance',label:'Assurance',note:'Use frontier reasoning and neutral audit.'},
];

export function AdaptiveRouting() {
  const [selected, setSelected] = useState('AR7');
  const [policy, setPolicy] = useState<Policy>('balanced');
  const task = tasks.find(item => item.id === selected) ?? tasks[0];
  const result = useMemo(() => routeTask(task, policy), [task, policy]);

  return <main className="routing-lab">
    <a className="skip-link" href="#router">Skip to task router</a>
    <header className="ar-header"><a href={path('/')} className="ar-brand"><b>CI</b><span>FIELD STUDY <small>/ ADAPTIVE ROUTING</small></span></a><nav aria-label="Showcase navigation"><a href={path('/')}>Field study</a><a href={path('/control-room/')}>Control Room</a><a href={path('/adaptive-routing/')} aria-current="page">Adaptive Routing</a></nav></header>

    <section className="ar-topline"><div><span>ROUTING POLICY / EXPLORER</span><h1>Match the workflow<br />to the work.</h1></div><p>Select a standard software-engineering task, then change the operating policy. The router explains where economical execution is credible and where planning, review, or audit earns its cost.</p></section>

    <section className="ar-workspace" id="router" aria-label="Adaptive task router">
      <aside className="ar-catalog"><div className="ar-panel-title"><span>01</span><div><strong>Task pack</strong><small>12 standard patterns</small></div></div><div className="ar-task-list">{tasks.map(item => <button key={item.id} onClick={() => setSelected(item.id)} className={item.id === task.id ? 'selected' : ''} aria-pressed={item.id === task.id}><span>{item.id}</span><div><strong>{item.title}</strong><small>{item.family} · L{item.complexity}</small><p>{item.brief}</p></div></button>)}</div></aside>

      <section className="ar-route"><div className="ar-panel-title"><span>02</span><div><strong>Recommended route</strong><small>Deterministic policy · no provider calls</small></div></div><div className="ar-task-brief"><div><span>{task.standard}</span><h2>{task.title}</h2><p>{task.brief}</p></div><div className="ar-score"><small>ROUTED DIFFICULTY</small><strong>{result.difficulty}<i>/5</i></strong></div></div>
        <div className="ar-policy" aria-label="Routing policy">{policies.map(item => <button key={item.id} onClick={() => setPolicy(item.id)} aria-pressed={policy === item.id} className={policy === item.id ? 'selected' : ''}><strong>{item.label}</strong><small>{item.note}</small></button>)}</div>
        <ol className="ar-stages">{result.route.map((item,index) => <li key={`${item.role}-${index}`}><span>{String(index+1).padStart(2,'0')}</span><div><small>{item.role}</small><strong>{item.assistant}<em>{item.model}</em></strong><p>{item.reason}</p></div></li>)}</ol>
      </section>

      <aside className="ar-evidence"><div className="ar-panel-title"><span>03</span><div><strong>Decision record</strong><small>Why this route</small></div></div><div className="ar-facts"><div><span>Provider stages</span><strong>{result.calls}</strong></div><div><span>Cost posture</span><strong>{result.posture}</strong></div><div><span>Risk</span><strong>{task.risk}/5</strong></div><div><span>Testability</span><strong>{task.testability}/5</strong></div></div><h3>Acceptance contract</h3><ul>{task.acceptance.map(item => <li key={item}>{item}</li>)}</ul><h3>Escalation rules</h3><ul><li>No meaningful edit by the stage deadline → replace the worker.</li><li>Scope drift → reject the patch before evaluation.</li><li>Tests fail to improve → preserve the attempt and escalate.</li><li>Medium or higher review finding → repair and rerun the unchanged gate.</li><li>Cost ceiling reached → stop; never spend silently.</li></ul></aside>
    </section>

    <section className="ar-method"><div><span>WHAT IS STANDARD HERE</span><h2>Representative task families, controlled execution.</h2><p>The pack follows common evaluation patterns: repository-level issue resolution, test generation, visual software repair, end-to-end product work, terminal operations, performance challenges, long-horizon engineering, and managerial decisions.</p></div><div className="ar-method-grid"><article><strong>Same start</strong><p>Named immutable fixture and fresh session.</p></article><article><strong>Same contract</strong><p>Model-neutral prompt and fixed permissions.</p></article><article><strong>Independent gate</strong><p>Evaluator stays outside the worker context.</p></article><article><strong>Repeated routes</strong><p>Reliability requires multiple observations.</p></article></div></section>

    <section className="ar-sources"><strong>REFERENCE PATTERNS</strong><p>These are original synthetic task designs inspired by established evaluation formats; they are not copied benchmark instances.</p><div><a href="https://github.com/SWE-bench/SWE-bench">SWE-bench ↗</a><a href="https://openai.com/index/swe-lancer/">SWE-Lancer ↗</a><a href="https://www.tbench.ai/benchmarks">Terminal-Bench ↗</a><a href="https://metr.org/blog/2024-11-22-evaluating-r-and-d-capabilities-of-llms/">RE-Bench ↗</a></div></section>

    <section className="ar-truth"><strong>Current evidence boundary</strong><p>This router is a transparent policy prototype. The Operations incident validates one full route, including a failed economical worker and successful fallback. It does not yet prove that these assignments are optimal across all twelve task families.</p><a href={path('/control-room/')}>Inspect the recorded run →</a></section>
    <section className="ar-recorded" aria-label="Recorded open-weight run"><div><span>RECORDED TRIAL / OPEN WEIGHTS</span><h2>{openWeightRun.task}</h2><p>{openWeightRun.route}</p></div><div className="ar-recorded-facts"><div><small>Baseline</small><strong>{openWeightRun.baseline}</strong></div><div><small>Independent result</small><strong>{openWeightRun.result}</strong></div><div><small>Final audit</small><strong>{openWeightRun.audit}</strong></div><div><small>Metered spend</small><strong>{openWeightRun.spend}</strong></div></div><p className="ar-recorded-caveat">{openWeightRun.caveat}</p></section>
    <footer className="ar-footer"><a href={path('/')}>← Field study</a><span>SCOPE · COST · RISK · EVIDENCE <b>/ ROUTE BEFORE RUN</b></span></footer>
  </main>;
}

'use client';
import { useEffect, useState } from 'react';
import run from '../../public/control-room/operations-incident.json';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const path = (value: string) => `${basePath}${value}`;
const duration = (seconds: number | null) => seconds === null ? 'Not recorded' : `${seconds.toFixed(3)} s`;
const cost = (value: number | null) => value === null ? 'Not reported' : `$${value.toFixed(7)}`;

export function ControlRoom() {
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [pace, setPace] = useState(5000);
  const stage = run.stages[chapter];
  const revealed = run.stages.slice(0, chapter + 1);
  const metered = revealed.reduce((sum, entry) => sum + (entry.meteredUsd ?? 0), 0);
  const seconds = revealed.reduce((sum, entry) => sum + (entry.seconds ?? 0), 0);
  const finished = chapter === run.stages.length - 1;

  useEffect(() => {
    if (!playing || finished) return;
    const timer = setTimeout(() => setChapter(value => Math.min(value + 1, run.stages.length - 1)), pace);
    return () => clearTimeout(timer);
  }, [playing, chapter, finished, pace]);
  function seek(value: number) { setPlaying(false); setChapter(value); }
  function play() {
    if (playing && !finished) { setPlaying(false); return; }
    if (finished) setChapter(0);
    setPlaying(true);
  }

  return <main className="control-room">
    <a className="skip-link" href="#replay">Skip to replay controls</a>
    <header className="cr-header"><a href={path('/')} className="cr-brand"><b>CI</b><span>FIELD STUDY <small>/ AI CONTROL ROOM</small></span></a><nav aria-label="Showcase navigation"><a href={path('/')}>← Field study</a><a href={path('/trade-capture/')}>Trade capture ↗</a><a href={path('/operations/')}>Operations lab <small>local</small></a></nav></header>
    <section className="cr-intro"><div><p className="cr-eyebrow">FROM COMPARING AGENTS TO COORDINATING THEM</p><h1>Watch the handoffs.<br /><em>Inspect the evidence.</em></h1><p>Astra diagnoses. Qwen stalls. Sonnet recovers the build. Opus challenges it. Sol repairs it. GLM audits the result.</p></div><aside><span className="cr-recorded">● RECORDED EVIDENCE</span><strong>{run.label}</strong><p>{run.date} · {run.mode}</p><small>No agents are running now. Every chapter comes from the completed isolated run.</small></aside></section>
    <section className="cr-player" id="replay" aria-label="Recorded workflow replay">
      <div className="cr-toolbar"><div><span className="cr-eyebrow">CHAPTER {String(chapter + 1).padStart(2,'0')} / {String(run.stages.length).padStart(2,'0')}</span><h2>{stage.title}</h2></div><div className="cr-playback"><button onClick={() => seek(Math.max(0, chapter - 1))} disabled={chapter === 0} aria-label="Previous chapter">←</button><button className="cr-play" onClick={play}>{playing && !finished ? 'Pause replay' : finished ? 'Replay from start' : 'Play replay'} <span aria-hidden="true">{playing && !finished ? 'Ⅱ' : '▶'}</span></button><button onClick={() => seek(Math.min(run.stages.length - 1, chapter + 1))} disabled={finished} aria-label="Next chapter">→</button></div></div>
      <div className="cr-scrub"><label htmlFor="chapter">Explore chapters</label><input id="chapter" type="range" min={1} max={run.stages.length} value={chapter + 1} onChange={event => seek(Number(event.target.value) - 1)} aria-valuetext={`${chapter + 1}: ${stage.title}`} /><label className="cr-pace">Presentation pace<select value={pace} onChange={event => setPace(Number(event.target.value))}><option value={5000}>5 sec / chapter</option><option value={10000}>10 sec / chapter</option><option value={2000}>2 sec / chapter</option></select></label></div>
      <p className="cr-timing-note">Playback pace is illustrative. Recorded stage durations are shown separately and do not imply parallel execution or uninterrupted project wall time.</p>
      <div className="cr-meters" aria-label="Evidence revealed so far"><div><span>RECORDED STAGE TIME</span><strong>{Math.round(seconds).toLocaleString()} <small>seconds</small></strong><p>Sum of revealed model stages · not wall time</p></div><div><span>METERED OPENROUTER</span><strong>${metered.toFixed(4)}</strong><p>Approved ceiling: $10 · subscriptions excluded</p></div><div><span>ACCEPTANCE GATE</span><strong>{finished ? '19 / 19' : chapter < 3 ? '4 / 8' : '8 / 8'}</strong><p>{finished ? '11 regression + 8 external' : chapter < 3 ? 'Seeded incident baseline' : 'External evaluator passing'}</p></div></div>
      <div className="cr-workbench"><section className="cr-rail" aria-label="Workflow chapters"><div className="cr-section-label">WORK GRAPH <span>select a stage</span></div>{run.stages.map((item, index) => <button key={item.id} onClick={() => seek(index)} className={`cr-stage ${index === chapter ? 'selected' : ''} ${index <= chapter ? item.state : 'unrevealed'}`} aria-current={index === chapter ? 'step' : undefined}><span className="cr-stage-number">{String(index + 1).padStart(2,'0')}</span><span><strong>{item.role}</strong><small>{item.assistant} · {item.model}</small><em>{index <= chapter ? item.outcome : 'Not yet revealed'}</em></span><b aria-hidden="true">{index === chapter ? '↗' : index <= chapter ? '•' : '○'}</b></button>)}</section>
        <section className="cr-inspector" aria-label="Selected stage evidence"><div className="cr-section-label">EVIDENCE INSPECTOR <span>chapter {chapter + 1}</span></div><div className="cr-inspector-body"><span className={`cr-outcome ${stage.state}`}>{stage.outcome}</span><h3>{stage.assistant}<small>{stage.model}</small></h3><p className="cr-summary">{stage.summary}</p><dl className="cr-facts"><div><dt>Recorded duration</dt><dd>{duration(stage.seconds)}</dd></div><div><dt>Metered API spend</dt><dd>{cost(stage.meteredUsd)}</dd></div><div><dt>Subscription CLI telemetry</dt><dd>{cost(stage.subscriptionTelemetryUsd)}<small>Not metered API spend</small></dd></div><div><dt>Depends on</dt><dd>{stage.dependsOn.length ? stage.dependsOn.map(id => run.stages.find(item => item.id === id)?.role).join(' · ') : 'Initial stage'}</dd></div></dl><h4>What the report supports</h4><ul>{stage.evidence.map(item => <li key={item}>{item}</li>)}</ul><div className="cr-lesson"><span>WHAT THIS HANDOFF TEACHES</span><p>{stage.lesson}</p></div></div></section>
      </div>
      <div className="cr-verdict" aria-live="polite"><span>{finished ? 'FINAL RECORDED OUTCOME' : 'CURRENT CHAPTER'}</span><strong>{finished ? 'Accepted. Qwen’s failure and Opus’s findings remain part of the result.' : `${stage.role}: ${stage.outcome}`}</strong><p>{finished ? 'The workflow moved from 4/8 external tests to 8/8, then integrated the independently reviewed hardening changes into the Operations Lab.' : 'Explore the remaining chapters to see the final outcome and limitations.'}</p></div>
    </section>
    <section className="cr-next"><div><span className="cr-eyebrow">THE APPLICATION BEHIND THE EVIDENCE</span><h2>Go from the run to the working surface.</h2><p>The Operations Lab contains the validated hardening improvements produced by this orchestration. Its local service lets you inject mismatches, interruptions, duplicates, and stale deliveries.</p><div className="cr-links"><a href={path('/operations/')}>Open Operations Lab → <small>Requires local service</small></a><a href={path('/trade-capture/')}>Open the earlier T7 application →</a></div></div><aside><span className="cr-eyebrow">CURRENT MODE</span><h3>Recorded run complete</h3><p>This viewer replays completed evidence. It does not make provider calls or expose a public run button.</p><small>Live audience-triggered execution remains a separate backend and safety design.</small></aside></section>
    <section className="cr-provenance"><h2>Evidence, with its limits intact.</h2><p>This is an editorial view of a newly executed isolated run, not a raw transcript or claim of continuous live execution.</p><details><summary>Read provenance and limitations</summary><p>Source report: <code>{run.source}</code><br />Run ID: <code>{run.sourceBlock}</code></p><ul>{run.limitations.map(item => <li key={item}>{item}</li>)}</ul><p>The downloadable summary contains only reviewed stage descriptions and telemetry. External evaluator contents, raw transcripts, credentials, and unrelated repository source are excluded.</p></details><a href={path('/control-room/operations-incident.json')} download="operations-incident-public-evidence.json">Download public evidence summary ↓</a><a href={path('/operations/')}>Open the implemented system ↗</a></section>
    <footer className="cr-footer"><a href={path('/')}>← Back to the field study</a><span>ASTRA · QWEN · SONNET · OPUS · SOL · GLM <b>/ RECORDED ORCHESTRATION</b></span></footer>
  </main>;
}

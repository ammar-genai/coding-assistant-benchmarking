import study from "../public/ergo-study.json";

export default function ErgoStudy({ basePath }: { basePath: string }) {
  return (
    <section className="model-section ergo-study" id="ergo-study" aria-labelledby="ergo-study-title">
      <div className="section-intro split-intro">
        <div><p className="section-kicker">December 2026 / Follow-up study</p><h2 id="ergo-study-title">Amazon Ergo, through OpenCode.</h2></div>
        <p>A separate follow-up to the historical study: one model route, fresh sessions, frozen tasks, and a $5 pilot budget. Different harness and date; these observations do not enter the Phase 2 rankings.</p>
      </div>
      <div className="ergo-summary" aria-label="Ergo study summary">
        <div><span>Completed observations</span><strong>{study.runs.length}</strong></div>
        <div><span>Write-task acceptance</span><strong>{study.write_passes}/{study.write_runs}</strong></div>
        <div><span>OpenRouter usage</span><strong>${study.account_usage_usd.toFixed(4)}</strong></div>
        <div><span>Approved budget</span><strong>$5.00</strong></div>
      </div>
      <p className="ergo-method">OpenCode {study.assistant_version} · Ergo 1.0 · OpenRouter → Amazon Bedrock US · Medium reasoning · Provider fallback disabled</p>
      <div className="table-shell" role="region" aria-label="Ergo follow-up task results" tabIndex={0}>
        <table>
          <caption className="ergo-caption">Observed task outcomes · December 11, 2026</caption>
          <thead><tr><th scope="col">Task</th><th scope="col">Outcome</th><th scope="col">Elapsed</th><th scope="col">Evidence</th><th scope="col">OpenCode-reported cost</th></tr></thead>
          <tbody>{study.runs.map((run) => (
            <tr key={run.run_id}>
              <td><strong>{run.label}</strong><span>{run.role}</span></td>
              <td>{run.verdict}</td><td>{(run.elapsed_ms / 1000).toFixed(3)} s</td>
              <td>{run.evidence}</td><td>${run.adapter_cost_usd.toFixed(4)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="ergo-notes">
        <p><strong>What this establishes.</strong> {study.conclusion}</p>
        <p><strong>Cost reconciliation.</strong> OpenCode reports ${study.adapter_cost_usd.toFixed(4)} across these runs. OpenRouter key usage is ${study.account_usage_usd.toFixed(4)}, including the access check and ancillary requests. Billing can arrive late; the key total is a budget reference, not a per-task allocation.</p>
        <p><strong>Method limits.</strong> T1 and T2 are pilots. T8 is manually reviewed; write tasks use visible and private tests plus scope checks. Both planned T10 observations count. Baseline <code>{study.baseline.slice(0, 7)}</code>; no intervention during a run. This small block cannot establish a universal winner.</p>
        <a href={`${basePath}/ergo-study.json`}>Download the public evidence summary <span aria-hidden="true">↗</span></a>
      </div>
    </section>
  );
}

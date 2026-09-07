# Astra operations incident: recorded multi-assistant orchestration

Date: 2026-09-06–07

Run ID: `operations-incident-2026-09-06T18-33-55-624Z`
Status: accepted implementation exercise; not added to the frozen Phase 1 or Phase 2 benchmark

## Verdict

**Pass.** The deliberately faulted operations engine began at 4/8 external tests and finished at 8/8, with an additional 11/11 final regression suite. Scope checks passed at every stage. Qwen's timeout remains a failed worker result even though the workflow ultimately succeeded.

## Workflow

| Stage | Assistant and model | Result | Time | Cost label |
|---|---|---|---:|---|
| Diagnosis and plan | Codex + GPT-6 Astra | Read-only pass; all four root causes identified | 55.946 s | Subscription; not exposed |
| Assigned implementation | OpenCode + Qwen3.8-27B | Timeout; zero files changed | 600.023 s | `$0.1398604` metered OpenRouter |
| Fallback implementation | Claude Code + Sonnet 5 | Scoped two-file patch; 9/9 worker tests and 8/8 external tests | 285.363 s | `$0.6887406` subscription CLI telemetry |
| Independent review | Claude Code + Opus 5 | Accept with two medium hardening findings; read-only | 277.801 s | `$0.6882310` subscription CLI telemetry |
| Integration repair | Codex + GPT-5.6 Sol | Both findings repaired; 11/11 regression and 8/8 external | 66.915 s | Subscription; not exposed |
| Independent audit | Pi + GLM 5.2 | Accept with evidentiary limits; read-only | 70.243 s | `$0.0355179156` metered OpenRouter |

Recorded stage time sums to 1,356.291 seconds. This is not wall time because the user paused between the fallback and review stages. Token totals remain in each adapter's definition and are not compared across assistants.

## Evidence

- The isolated fixture and contract were hashed before execution. The evaluator was copied outside the worker workspace before the worker ran.
- The seeded baseline failed concurrency, restart recovery, newest-first delivery, and mismatch/retry coverage.
- Astra changed no files. Its diagnosis correctly located the four seeded defects and proposed adversarial coverage.
- Qwen made no edits before the fixed ten-minute timeout. The failure was not restarted or replaced.
- Sonnet changed only `store.mjs` and `regression.test.mjs`. Its nine tests passed and the external evaluator reached 8/8.
- Opus changed no files and returned `ACCEPT` with two medium findings: rollback error preservation and terminal handling for an invalid confirmation.
- Sol changed the same two allowed files, repaired both findings, and added two focused tests. Final results were 11/11 and 8/8.
- GLM changed no files and returned `ACCEPT`. It traced the invariants directly but correctly stated that its read-only workspace could not execute or inspect the external evaluator.
- The validated hardening changes were integrated into the real Operations Lab after the recorded run.

The raw evidence remains under `benchmark/runs/operations-incident-2026-09-06T18-33-55-624Z/`. It is ignored by Git and is not exposed in the public viewer.

## Telemetry

Metered OpenRouter spend was `$0.1753783156` against the separately approved `$10` ceiling. Qwen contributed `$0.1398604`; GLM's authoritative final Pi usage record contributed `$0.0355179156`. An earlier streaming sum double-counted intermediate Pi messages and was corrected in the manifest with an explicit note.

Claude's `$1.3769716` combined value is subscription CLI equivalent-cost telemetry, not billed project API spend. Codex subscription stages exposed no comparable dollar amount. Missing values are not treated as zero cost.

## Limitations

- This is a new implementation and orchestration exercise, not a comparable row in the frozen earlier study.
- It is one recorded observation. It shows this workflow's behavior, not general model reliability.
- The run was sequential. It does not demonstrate parallel agent execution or a live public backend.
- The worker regression suite was visible to later reviewers. The external evaluator was withheld from model workspaces, but the Pi audit received a verification summary.
- Opus and Sonnet used the same assistant product in fresh sessions. Independence here means fresh context and read-only review, not a different vendor for that stage.
- Final application integration includes two review hardening changes. The seeded functional fixes already existed in the Operations Lab and were tested through an isolated faulted copy.

## Practical result

The most compelling finding is the recovery path itself: Astra diagnosed quickly; Qwen failed without a patch; Sonnet recovered the implementation; Opus found two latent hardening gaps after green tests; Sol repaired them; and GLM independently accepted the resulting invariants. The workflow succeeded because failures and role changes were explicit, not because every assigned model succeeded.

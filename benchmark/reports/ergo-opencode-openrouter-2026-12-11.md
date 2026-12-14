# Amazon Ergo / OpenCode follow-up

Date: December 11, 2026. Status: cycle complete; local website integration.

This is a separate follow-up study, not an amendment to the frozen historical study or a sixth entry in the neutral Pi comparison.

## Method

- Separate follow-up dated December 11, 2026, with OpenCode 1.18.21 and amazon/ergo-1.0 through OpenRouter.
- Requested upstream endpoint amazon-bedrock/us, fallback disabled, medium reasoning, 32,000-token output limit.
- Historical baseline aee058d68c8cea2b1799e87eee2b9e88ba5a540d; original task prompts and acceptance suites unchanged.
- T1 and T2 were exploratory pilots. T8, T9, and two T10 observations complete the follow-up cycle.
- T10 repeat planned before either T10 outcome was inspected. Both observations retained.
- Analysis reviews were not blinded. No composite quality score or cross-harness ranking is claimed.
- OpenCode adapter cost estimates and OpenRouter key usage have different coverage. OpenRouter usage includes access check, ancillary calls, and delayed billing. Do not allocate account deltas to individual tasks.
- Raw evidence remains local. Public export excludes raw transcripts, hidden test content, credentials, and account identifiers.

## Observed results

| Task | Verdict | Time | OpenCode-reported cost |
|---|---|---:|---:|
| T1 · Repository analysis | Pass (manual review) | 38.744 s | $0.031963 |
| T2 · Eligibility filter | Pass | 12.147 s | $0.003136 |
| T8 · Change-impact analysis | Pass (manual review) | 22.335 s | $0.017146 |
| T9 · Capacity allocation | Pass | 79.037 s | $0.072450 |
| T10 · Concurrent event projector · 1 | Pass | 133.603 s | $0.130393 |
| T10 · Concurrent event projector · 2 | Pass | 122.948 s | $0.129856 |

## Evidence review

All six prompts match their frozen task files and manifest digests. Each run started from the named clean baseline in a fresh isolated workspace. The analysis workspaces were unchanged. Write acceptance comes from saved visible/private checks and changed-path scope; process completion alone is not acceptance. Raw runner acceptance for analysis remains pending; manual review is recorded separately.

T1: reviewed architecture, request flow, verification commands, three evidence-based risks, and a five-step change plan. The 687-word answer uses all required sections and cites inspected files.

T8: reviewed the original fixture against the memo. It accurately traces normalization and save-before-publish, preserves append-only audit history with an active supersession projection, identifies missing-target/trade-mismatch/replay/publication risks, and proposes focused immutable-input and recovery tests. It stays below 1,000 words and uses all required sections. This is an unblinded qualitative rubric review, not a numeric score.

## Telemetry and budget

OpenCode-reported sum: $0.384944. OpenRouter metered key usage at the final check: $0.680560, including the earlier $0.0002453 access check. Approved ceiling: $5. No new run was started at or above the $3.50 operational stop point. Provider billing may arrive late. The key's configured $10 limit was not changed; the $5 pilot budget was tracked operationally.

## Interpretation

4 of 4 write observations passed the frozen acceptance checks. The two analysis observations were manually reviewed. These are observed outcomes in OpenCode, not a controlled ranking against the historical Pi models.

No direct quality, speed, or cost ranking against historical Pi routes is justified: harness, date, provider endpoint, and reasoning configuration differ. Two T10 observations provide limited repeat evidence. The public JSON is a sanitized summary, not a substitute for locally saved raw runs.

## Run evidence

- `benchmark/runs/2026-12-11T22-12-56.221Z_opencode_T1-repo-map/`: manifest, frozen prompt, stdout/stderr, saved patch, changed-path inventory, verification, and raw result.
- `benchmark/runs/2026-12-11T22-17-47.983Z_opencode_T2-filter-valid-runs/`: manifest, frozen prompt, stdout/stderr, saved patch, changed-path inventory, verification, and raw result.
- `benchmark/runs/2026-12-11T22-19-40.686Z_opencode_T8-change-impact-analysis/`: manifest, frozen prompt, stdout/stderr, saved patch, changed-path inventory, verification, and raw result.
- `benchmark/runs/2026-12-11T22-20-03.502Z_opencode_T9-capacity-allocation/`: manifest, frozen prompt, stdout/stderr, saved patch, changed-path inventory, verification, and raw result.
- `benchmark/runs/2026-12-11T22-21-23.264Z_opencode_T10-event-projector/`: manifest, frozen prompt, stdout/stderr, saved patch, changed-path inventory, verification, and raw result.
- `benchmark/runs/2026-12-11T22-23-37.842Z_opencode_T10-event-projector/`: manifest, frozen prompt, stdout/stderr, saved patch, changed-path inventory, verification, and raw result.

## Website verification

TypeScript, application build, 22 application/rendered-output tests, 12 operations tests, four MCP tests, benchmark validation, and Phase 2 validation passed. Lint passed with four pre-existing unused-variable warnings in older saved run artifacts. Two operations HTTP checks initially failed because sandbox loopback binding was denied; both passed when rerun with local network permission. The GitHub Pages static export built successfully with the existing /coding-intelligence-field-study base path; its public JSON matches the source summary.

Browser QA inspected the new section at desktop and 390px mobile width. All six rows and the cost/method caveats were present. The page remained 390px wide; the 850px table scrolls within its 348px container. No browser console errors or warnings were observed. Initial preview connection errors were resolved after the local server became ready and a fresh tab was opened.

Publication state: local source and static export updated; no commit, push, or deployment performed.

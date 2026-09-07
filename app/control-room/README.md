# AI Control Room — recorded viewer

The `/control-room/` route is a static-compatible replay of the recorded operations incident run. The homepage links to it as a separate showcase while preserving the original field-study pages. All internal links respect `NEXT_PUBLIC_BASE_PATH` for GitHub Pages.

`public/control-room/operations-incident.json` is an explicitly authored public summary sourced from `benchmark/reports/Astra-operations-orchestration.md`. Its eight chapters preserve the failing baseline, Astra diagnosis, Qwen timeout, Sonnet fallback, Opus findings, Sol repair, GLM audit, and final independent acceptance. Metered OpenRouter spend and Claude subscription CLI telemetry remain separate. No patches, evaluator source, credentials, account details, or raw transcripts are exported.

The player supports play/pause, chapter selection, keyboard range scrubbing, previous/next, restart, and presentation pace. Playback timing is illustrative. The viewer makes no provider calls and does not represent a currently running session.

The raw recorded evidence remains in the ignored run directory named by the public artifact. The two review-driven hardening changes are integrated into the Operations Lab and covered by its local test suite.

## Verification (2026-09-07)

- `npm run verify` passed: typecheck, lint, production build, 17 site/domain/evidence tests, 12 Operations Lab tests, 4 audit-MCP tests, and frozen benchmark validation.
- The GitHub Pages export passed with the `/coding-intelligence-field-study` base path. The exported Control Room, Operations Lab link, and public evidence download use that subpath.
- Browser checks selected the preserved Qwen timeout and final acceptance chapters. The final state showed 19/19 checks, `$0.1754` metered OpenRouter spend, the complete six-model handoff, and a disabled Next control. The observed narrow layout remained readable.

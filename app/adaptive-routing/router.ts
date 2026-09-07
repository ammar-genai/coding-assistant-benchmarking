export type Policy = 'economy' | 'balanced' | 'assurance';
export type Level = 1 | 2 | 3 | 4 | 5;

export type RoutingTask = {
  id: string;
  title: string;
  family: string;
  standard: string;
  brief: string;
  complexity: Level;
  ambiguity: Level;
  risk: Level;
  context: Level;
  testability: Level;
  acceptance: string[];
};

export type RouteStage = {
  role: string;
  assistant: string;
  model: string;
  reason: string;
  optional?: boolean;
};

export const openWeightRun = {
  task: 'AR8 · Harden an authorization boundary',
  route: 'GLM 5.3 → Qwen3-Coder-Next → GLM 5.3 Flash',
  baseline: '2/10 external checks',
  result: '10/10 external checks',
  audit: 'ACCEPT with evidence gaps',
  spend: '$0.46 metered',
  caveat: 'The candidate-authored regression suite was broken (0/18); the independent evaluator remained the acceptance gate.',
};

export const tasks: RoutingTask[] = [
  { id:'AR1', title:'Map an unfamiliar repository', family:'Understanding', standard:'Repository comprehension', brief:'Explain architecture, execution paths, ownership boundaries, and likely change points without editing files.', complexity:1, ambiguity:2, risk:1, context:3, testability:2, acceptance:['No workspace changes','Claims cite concrete files','Critical path and uncertainty identified'] },
  { id:'AR2', title:'Repair a localized issue', family:'Issue resolution', standard:'SWE-bench pattern', brief:'Fix a reproducible edge-case bug in an existing repository with a narrow patch.', complexity:2, ambiguity:2, risk:2, context:2, testability:5, acceptance:['Reproduction fails before the fix','Visible and withheld tests pass','Patch stays within expected scope'] },
  { id:'AR3', title:'Write a discriminating regression', family:'Verification', standard:'Test-generation pattern', brief:'Turn a reported defect into a test that fails on the old implementation and passes on the repaired one.', complexity:2, ambiguity:3, risk:2, context:2, testability:5, acceptance:['Test detects the original defect','Test avoids implementation mirroring','No unrelated production changes'] },
  { id:'AR4', title:'Build a cross-layer feature', family:'Product engineering', standard:'SWE-Lancer pattern', brief:'Add a user-visible capability spanning domain logic, an API boundary, interface state, tests, and documentation.', complexity:3, ambiguity:3, risk:3, context:4, testability:4, acceptance:['End-to-end behavior works','Domain and UI checks pass','Existing behavior does not regress'] },
  { id:'AR5', title:'Repair a responsive interface', family:'Visual software', standard:'SWE-bench Multimodal pattern', brief:'Correct a responsive and accessible interaction using a reference state and browser-observable acceptance criteria.', complexity:3, ambiguity:3, risk:2, context:3, testability:3, acceptance:['Keyboard flow remains complete','Target layouts match the contract','No runtime or accessibility errors'] },
  { id:'AR6', title:'Migrate a dependency or API', family:'Maintenance', standard:'Repository migration', brief:'Upgrade a breaking dependency, adapt call sites, and preserve compatibility across the supported surface.', complexity:3, ambiguity:2, risk:4, context:4, testability:4, acceptance:['Build and full suite pass','Deprecated API is removed','Behavioral changes are documented'] },
  { id:'AR7', title:'Recover a concurrent event system', family:'Reliability', standard:'Incident repair', brief:'Repair idempotency, ordering, retries, and restart recovery in a persisted asynchronous workflow.', complexity:4, ambiguity:4, risk:5, context:4, testability:4, acceptance:['Adversarial ordering tests pass','Restart recovery is exactly-once','Stale events cannot regress state'] },
  { id:'AR8', title:'Harden an authorization boundary', family:'Security', standard:'Adversarial patch review', brief:'Fix an authorization flaw while preserving intended access and defending against alternate request paths.', complexity:4, ambiguity:3, risk:5, context:4, testability:4, acceptance:['Exploit test fails before the fix','Positive and negative paths pass','Independent security review accepts'] },
  { id:'AR9', title:'Restore a broken service environment', family:'Operations', standard:'Terminal-Bench pattern', brief:'Diagnose and repair a multi-process service using logs, configuration, shell tools, and health checks.', complexity:4, ambiguity:4, risk:4, context:4, testability:4, acceptance:['Service survives a clean restart','Health and behavior checks pass','Configuration change is minimal'] },
  { id:'AR10', title:'Eliminate a performance regression', family:'Optimization', standard:'Terminal challenge pattern', brief:'Improve a measured bottleneck without weakening correctness or gaming the benchmark.', complexity:4, ambiguity:4, risk:4, context:5, testability:5, acceptance:['Correctness suite remains green','Median benchmark improves materially','No fixture-specific shortcut'] },
  { id:'AR11', title:'Refactor a legacy subsystem', family:'Long horizon', standard:'Long-horizon engineering', brief:'Restructure a coupled subsystem across many files while preserving behavior and creating migration checkpoints.', complexity:5, ambiguity:4, risk:5, context:5, testability:3, acceptance:['Milestones are independently verifiable','Compatibility path is retained','Full regression suite and review pass'] },
  { id:'AR12', title:'Choose between implementation proposals', family:'Technical leadership', standard:'SWE-Lancer managerial pattern', brief:'Compare competing technical proposals, surface hidden assumptions, and select a path with explicit tradeoffs.', complexity:4, ambiguity:5, risk:4, context:4, testability:2, acceptance:['Decision uses a frozen rubric','Rejected options receive concrete reasons','Risks and validation plan are explicit'] },
];

const stage = (role:string, assistant:string, model:string, reason:string, optional=false):RouteStage => ({role,assistant,model,reason,optional});

export function routeTask(task: RoutingTask, policy: Policy) {
  const difficulty = Math.round((task.complexity * 3 + task.ambiguity * 2 + task.risk * 3 + task.context - task.testability) / 8);
  const highRisk = task.risk >= 4;
  const unclear = task.ambiguity >= 4;
  const route: RouteStage[] = [];

  if (difficulty >= 4 || unclear || (policy === 'assurance' && difficulty >= 3)) {
    route.push(stage('Diagnose and bound','Codex','GPT-6 Astra','High ambiguity or system-wide reasoning makes an explicit plan valuable.'));
  }

  if (policy === 'economy' && difficulty <= 3 && !highRisk) {
    route.push(stage('Implement','OpenCode','Validated low-cost route','Start with a bounded economical worker and require an early edit.'));
  } else if (difficulty <= 2) {
    route.push(stage('Implement','Codex','GPT-5.6 Sol','A strong workhorse can own a well-specified, testable change directly.'));
  } else {
    route.push(stage('Implement','Claude Code','Claude Sonnet','Use a capable implementation worker for cross-file or recovery work.'));
  }

  if (policy !== 'economy' || highRisk || task.testability <= 3) {
    route.push(stage('Challenge','Claude Code','Claude Opus','Independent review targets counterexamples, scope drift, and missed failure paths.'));
  }

  if (highRisk || difficulty >= 4 || policy === 'assurance') {
    route.push(stage('Repair and integrate','Codex','GPT-5.6 Sol','Resolve concrete review findings and rerun the unchanged acceptance gate.'));
  }

  if (policy === 'assurance' || task.risk === 5) {
    route.push(stage('Audit invariants','Pi','GLM 5.2','A neutral read-only pass adds source-level evidence while preserving evaluator independence.'));
  }

  route.push(stage('Accept or reject','Independent harness','Frozen evaluator','Only unchanged tests, scope checks, and evidence decide success.'));
  const posture = route.length <= 2 ? 'Low' : route.length <= 4 ? 'Moderate' : 'High';
  return { difficulty: Math.max(1, Math.min(5, difficulty)), route, calls: route.length - 1, posture };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const run = JSON.parse(readFileSync(new URL('../public/control-room/operations-incident.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../benchmark/reports/Astra-operations-orchestration.md', import.meta.url), 'utf8');

test('public reconstruction retains recorded telemetry and explicit missing values', () => {
  assert.equal(new Set(run.stages.map(stage => stage.id)).size, run.stages.length);
  const seen = new Set();
  for (const stage of run.stages) {
    for (const parent of stage.dependsOn) assert.ok(seen.has(parent), `${parent} must precede ${stage.id}`);
    seen.add(stage.id);
    if (stage.seconds !== null) assert.ok(source.includes(stage.seconds.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })), `Source must support ${stage.seconds}`);
    if (stage.meteredUsd !== null) assert.ok(source.includes(stage.meteredUsd.toFixed(7)));
    if (stage.subscriptionTelemetryUsd !== null) assert.ok(source.includes(stage.subscriptionTelemetryUsd.toFixed(7)));
  }
  assert.equal(run.stages.reduce((sum, stage) => sum + (stage.meteredUsd ?? 0), 0).toFixed(10), '0.1753783156');
  assert.equal(run.stages.reduce((sum, stage) => sum + (stage.seconds ?? 0), 0).toFixed(3), '1356.291');
  assert.equal(run.stages.find(stage => stage.id === 'baseline').seconds, null);
  assert.equal(run.stages.find(stage => stage.id === 'accepted').seconds, null);
  assert.equal(run.stages.find(stage => stage.id === 'qwen').state, 'failed');
  assert.equal(run.stages.find(stage => stage.id === 'qwen').outcome, 'TIMEOUT · zero files changed');
  assert.equal(run.stages.find(stage => stage.id === 'accepted').outcome, 'PASS · 19/19 final checks');
});

test('public artifact uses a narrow presentation schema and excludes raw execution artifacts', () => {
  const allowed = ['id', 'role', 'assistant', 'model', 'state', 'outcome', 'seconds', 'meteredUsd', 'subscriptionTelemetryUsd', 'title', 'summary', 'evidence', 'lesson', 'dependsOn'].sort();
  for (const stage of run.stages) assert.deepEqual(Object.keys(stage).sort(), allowed);
  assert.ok(run.limitations.some(value => value.includes('recorded run')));
  assert.ok(run.limitations.some(value => value.includes('not project wall time')));
  assert.ok(run.limitations.some(value => value.includes('not billed API spend')));
  assert.ok(run.limitations.some(value => value.includes('could not execute the external evaluator')));
});

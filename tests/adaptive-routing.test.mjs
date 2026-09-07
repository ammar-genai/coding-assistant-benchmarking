import test from 'node:test';
import assert from 'node:assert/strict';
import { routeTask, tasks } from '../app/adaptive-routing/router.ts';

test('task pack covers twelve unique standard engineering patterns', () => {
  assert.equal(tasks.length, 12);
  assert.equal(new Set(tasks.map(task => task.id)).size, 12);
  for (const task of tasks) {
    assert.equal(task.acceptance.length, 3);
    for (const value of ['complexity','ambiguity','risk','context','testability']) {
      assert.ok(task[value] >= 1 && task[value] <= 5);
    }
  }
});

test('policy increases assurance without removing the independent gate', () => {
  const task = tasks.find(item => item.id === 'AR4');
  const economy = routeTask(task, 'economy');
  const balanced = routeTask(task, 'balanced');
  const assurance = routeTask(task, 'assurance');
  assert.ok(economy.route.length <= balanced.route.length);
  assert.ok(balanced.route.length <= assurance.route.length);
  for (const result of [economy, balanced, assurance]) {
    assert.equal(result.route.at(-1).role, 'Accept or reject');
  }
});

test('critical concurrent recovery receives planning, review, repair and audit', () => {
  const task = tasks.find(item => item.id === 'AR7');
  const result = routeTask(task, 'balanced');
  assert.deepEqual(result.route.map(stage => stage.role), [
    'Diagnose and bound','Implement','Challenge','Repair and integrate','Audit invariants','Accept or reject',
  ]);
});

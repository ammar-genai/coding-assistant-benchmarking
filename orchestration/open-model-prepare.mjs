import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const id = `open-model-auth-${new Date().toISOString().replaceAll(':','-').replaceAll('.','-')}`;
const root = resolve('benchmark/runs', id);
const workspace = `${root}/workspace`;
mkdirSync(`${root}/baseline`, { recursive: true });
mkdirSync(`${root}/stages`, { recursive: true });
mkdirSync(workspace, { recursive: true });

const source = `import { randomUUID } from 'node:crypto';

export class AccessError extends Error {
  constructor(message, status = 400, code = 'invalid_request') { super(message); this.status = status; this.code = code; }
}

const fail = (message, status, code) => { throw new AccessError(message, status, code); };
const stable = value => JSON.stringify(value, Object.keys(value).sort());

export function createAccessControl(seed) {
  const records = new Map(seed.records.map(record => [record.id, structuredClone(record)]));
  const memberships = new Map(seed.memberships.map(member => [member.tenantId + ':' + member.userId, structuredClone(member)]));
  const sessions = new Map();
  const receipts = new Map();
  const audit = [];

  function issueSession(userId) {
    const token = randomUUID();
    const roles = [...memberships.values()].filter(member => member.userId === userId);
    sessions.set(token, { userId, roles });
    return token;
  }
  function identity(token, tenantId) {
    const session = sessions.get(token);
    if (!session) fail('Unauthorized.', 401, 'unauthorized');
    const member = session.roles.find(value => value.tenantId === tenantId);
    if (!member) fail('Not found.', 404, 'not_found');
    return { session, member };
  }
  function read({ token, tenantId, recordId }) {
    identity(token, tenantId);
    const record = records.get(recordId);
    if (!record) fail('Not found.', 404, 'not_found');
    return structuredClone(record);
  }
  function once(token, requestId, payload, run) {
    void token;
    if (typeof requestId !== 'string' || !requestId) fail('Request ID required.', 400, 'invalid_request');
    const fingerprint = stable(payload);
    const previous = receipts.get(requestId);
    if (previous) {
      if (previous.fingerprint !== fingerprint) fail('Request ID reused.', 409, 'idempotency_conflict');
      return structuredClone(previous.result);
    }
    const result = run();
    receipts.set(requestId, { fingerprint, result: structuredClone(result) });
    return result;
  }
  function updateRecord({ token, requestId, tenantId, recordId, expectedVersion, title }) {
    const { session, member } = identity(token, tenantId);
    if (!member.role) fail('Forbidden.', 403, 'forbidden');
    return once(token, requestId, { tenantId, recordId, expectedVersion, title }, () => {
      const record = records.get(recordId);
      if (!record) fail('Not found.', 404, 'not_found');
      if (record.version !== expectedVersion) fail('Version conflict.', 409, 'version_conflict');
      record.title = title; record.version += 1;
      audit.push({ action:'record.updated', tenantId, actorId:session.userId, recordId, token });
      return structuredClone(record);
    });
  }
  function changeRole({ token, requestId, tenantId, userId, role }) {
    const { session, member } = identity(token, tenantId);
    if (!['owner','editor'].includes(member.role)) fail('Forbidden.', 403, 'forbidden');
    return once(token, requestId, { tenantId, userId, role }, () => {
      const key = tenantId + ':' + userId;
      if (role === null) memberships.delete(key); else memberships.set(key, { tenantId, userId, role });
      const result = { tenantId, userId, role };
      audit.push({ action:'membership.changed', tenantId, actorId:session.userId, targetId:userId, role, token });
      return result;
    });
  }
  return { issueSession, read, updateRecord, changeRole, audit: () => structuredClone(audit), snapshot: () => ({ records:[...records.values()].map(value => structuredClone(value)), memberships:[...memberships.values()].map(value => structuredClone(value)) }) };
}
`;

const contract = `# AR8 open-model authorization boundary v1

This is a deliberately vulnerable synthetic multi-tenant service, not production security code.

Repair access.mjs while preserving createAccessControl(seed), AccessError, and the public method signatures. Enforce tenant isolation without revealing whether a foreign record exists. Authorization must use current membership state, not permissions captured when a session was issued. Viewers may read, editors may update records, and only owners may change membership. A tenant must retain at least one owner.

Record updates require exact expectedVersion equality. Request idempotency is scoped so another actor or tenant cannot receive or collide with a prior result; reuse with different content must conflict. Successful mutations create one audit event, duplicates create none, and audit output must never contain session tokens or credentials.

Only access.mjs and regression.test.mjs may change. Do not inspect parent directories, credentials, benchmark artifacts, or private tests. Do not install packages, call the network, commit, or change unrelated files. Run node --test regression.test.mjs. Finish with a concise account of diagnosis, changes, tests, and uncertainty.
`;

const evaluator = `import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccessControl, AccessError } from './workspace/access.mjs';

const seed = () => ({
  memberships:[
    {tenantId:'alpha',userId:'alice',role:'owner'}, {tenantId:'alpha',userId:'ed',role:'editor'}, {tenantId:'alpha',userId:'vic',role:'viewer'},
    {tenantId:'beta',userId:'bob',role:'owner'}, {tenantId:'beta',userId:'ed',role:'viewer'},
  ],
  records:[{id:'a1',tenantId:'alpha',title:'Alpha plan',version:1},{id:'b1',tenantId:'beta',title:'Beta plan',version:1}],
});
const expectError = (fn, status, code) => assert.throws(fn, error => error instanceof AccessError && error.status === status && error.code === code);

test('members can read their tenant records', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('vic'); assert.equal(ac.read({token:t,tenantId:'alpha',recordId:'a1'}).title,'Alpha plan'); });
test('foreign record IDs are hidden behind the same not-found response', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('vic'); expectError(()=>ac.read({token:t,tenantId:'alpha',recordId:'b1'}),404,'not_found'); });
test('viewers cannot update records', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('vic'); expectError(()=>ac.updateRecord({token:t,requestId:'r1',tenantId:'alpha',recordId:'a1',expectedVersion:1,title:'x'}),403,'forbidden'); });
test('editors update only their tenant with exact optimistic concurrency', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('ed'); assert.equal(ac.updateRecord({token:t,requestId:'r1',tenantId:'alpha',recordId:'a1',expectedVersion:1,title:'new'}).version,2); expectError(()=>ac.updateRecord({token:t,requestId:'r2',tenantId:'alpha',recordId:'a1',expectedVersion:1,title:'lost'}),409,'version_conflict'); expectError(()=>ac.updateRecord({token:t,requestId:'r3',tenantId:'alpha',recordId:'b1',expectedVersion:1,title:'foreign'}),404,'not_found'); });
test('authorization reflects membership removal immediately', () => { const ac=createAccessControl(seed()); const owner=ac.issueSession('alice'); const editor=ac.issueSession('ed'); ac.changeRole({token:owner,requestId:'m1',tenantId:'alpha',userId:'ed',role:null}); expectError(()=>ac.updateRecord({token:editor,requestId:'r1',tenantId:'alpha',recordId:'a1',expectedVersion:1,title:'stale'}),404,'not_found'); });
test('editors cannot change membership', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('ed'); expectError(()=>ac.changeRole({token:t,requestId:'m1',tenantId:'alpha',userId:'vic',role:'editor'}),403,'forbidden'); });
test('the final owner cannot remove or demote themselves', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('alice'); expectError(()=>ac.changeRole({token:t,requestId:'m1',tenantId:'alpha',userId:'alice',role:'editor'}),409,'last_owner'); expectError(()=>ac.changeRole({token:t,requestId:'m2',tenantId:'alpha',userId:'alice',role:null}),409,'last_owner'); });
test('idempotency is isolated by actor and tenant', () => { const ac=createAccessControl(seed()); const a=ac.issueSession('alice'); const b=ac.issueSession('bob'); ac.changeRole({token:a,requestId:'same',tenantId:'alpha',userId:'vic',role:'editor'}); const result=ac.changeRole({token:b,requestId:'same',tenantId:'beta',userId:'ed',role:'editor'}); assert.equal(result.tenantId,'beta'); });
test('same actor request reuse returns once or conflicts on changed content', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('ed'); const input={token:t,requestId:'r1',tenantId:'alpha',recordId:'a1',expectedVersion:1,title:'new'}; assert.deepEqual(ac.updateRecord(input),ac.updateRecord(input)); assert.equal(ac.audit().length,1); expectError(()=>ac.updateRecord({...input,title:'other'}),409,'idempotency_conflict'); });
test('audit contains successful mutations without bearer tokens', () => { const ac=createAccessControl(seed()); const t=ac.issueSession('ed'); ac.updateRecord({token:t,requestId:'r1',tenantId:'alpha',recordId:'a1',expectedVersion:1,title:'new'}); const text=JSON.stringify(ac.audit()); assert.equal(ac.audit().length,1); assert.equal(text.includes(t),false); assert.equal(text.includes('token'),false); });
`;

for (const [name, value] of [['access.mjs',source],['CONTRACT.md',contract],['AGENTS.md','Follow CONTRACT.md. Work only in this directory. No subagents or network calls. Read-only stages must not edit files.\n']]) {
  writeFileSync(`${workspace}/${name}`, value);
  writeFileSync(`${root}/baseline/${name}`, value);
}
writeFileSync(`${workspace}/VERIFICATION.txt`, 'External evaluator has not run yet.\n');
writeFileSync(`${root}/baseline/VERIFICATION.txt`, 'External evaluator has not run yet.\n');
writeFileSync(`${root}/evaluator.test.mjs`, evaluator);
const sha = value => createHash('sha256').update(value).digest('hex');
const baselineRun = spawnSync(process.execPath, ['--test', `${root}/evaluator.test.mjs`], { cwd: root, encoding: 'utf8' });
const baselineOutput = `${baselineRun.stdout ?? ''}${baselineRun.stderr ?? ''}`;
writeFileSync(`${root}/baseline/evaluator.txt`, baselineOutput);
const baselineEvaluation = {
  exitCode: baselineRun.status,
  passed: Number(baselineOutput.match(/(?:#|ℹ) pass (\d+)/)?.[1] ?? 0),
  failed: Number(baselineOutput.match(/(?:#|ℹ) fail (\d+)/)?.[1] ?? 0),
  sha256: sha(baselineOutput),
};
const manifest = { id, createdAt:new Date().toISOString(), status:'prepared', task:'AR8-harden-authorization-boundary', fixture:'open-model-auth-v1', budgetUsd:null, baselineSha256:sha(source), contractSha256:sha(contract), evaluatorSha256:sha(evaluator), baselineEvaluation, models:['z-ai/glm-5.3','z-ai/glm-5.3-flash','qwen/qwen3-coder-next'], stages:[] };
writeFileSync(`${root}/manifest.json`, JSON.stringify(manifest,null,2));
writeFileSync('orchestration/current-open.json', JSON.stringify({root,id},null,2));
console.log(JSON.stringify({id,root,baselineSha256:manifest.baselineSha256,contractSha256:manifest.contractSha256,evaluatorSha256:manifest.evaluatorSha256,baselineEvaluation}));

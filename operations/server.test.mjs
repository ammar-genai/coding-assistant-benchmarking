import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function launch(path) {
  const child = spawn(process.execPath, ['operations/server.mjs'], { env: { ...process.env, OPERATIONS_DB: path, OPERATIONS_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let diagnostics = '';
  child.stderr.on('data', data => { diagnostics += data; });
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill(); reject(new Error(`Server startup timed out: ${diagnostics}`)); }, 10000);
    child.once('error', error => { clearTimeout(timeout); reject(error); });
    child.once('exit', code => { clearTimeout(timeout); reject(new Error(`Server exited ${code}: ${diagnostics}`)); });
    child.stdout.on('data', data => {
      const match = String(data).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) { clearTimeout(timeout); resolve(match[0]); }
    });
  });
  return { child, url };
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGKILL');
  await exited;
}
const post = (url, path, data, extra = {}) => fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(data) });

test('HTTP process kill/restart recovers an independently committed confirmation exactly once', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'operations-http-'));
  const path = join(directory, 'db.sqlite');
  let service = await launch(path);
  t.after(async () => { await stop(service.child); rmSync(directory, { recursive: true }); });
  const command = { action: 'book', commandId: 'http-book', face: 1000, priceTicks: 9950, side: 'buy', counterparty: 'Synthetic Dealer' };
  assert.equal((await post(service.url, '/command', command)).status, 200);
  let state = await (await fetch(`${service.url}/state`)).json();
  assert.equal((await post(service.url, '/deliver', { messageId: state.messages[0].id, mode: 'interrupt' })).status, 503);
  await stop(service.child);
  service = await launch(path);
  state = await (await fetch(`${service.url}/state`)).json();
  assert.equal(state.messages[0].status, 'pending');
  assert.equal(state.receiptCount, 1);
  assert.equal((await post(service.url, '/recover', {})).status, 200);
  state = await (await fetch(`${service.url}/state`)).json();
  assert.equal(state.trades[0].reconciliation, 'matched');
  assert.equal(state.receiptCount, 1);
  const duplicate = await (await post(service.url, '/command', command)).json();
  assert.equal(duplicate.duplicate, true);
  const amend = { ...command, action: 'amend', tradeId: state.trades[0].id, expectedVersion: 1 };
  const responses = await Promise.all(['a', 'b'].map(commandId => post(service.url, '/command', { ...amend, commandId })));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
});

test('HTTP validates origins, content type, malformed payloads and body limits', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'operations-http-'));
  const service = await launch(join(directory, 'db.sqlite'));
  t.after(async () => { await stop(service.child); rmSync(directory, { recursive: true }); });
  assert.equal((await post(service.url, '/recover', {}, { Origin: 'https://untrusted.example' })).status, 403);
  const hostStatus = await new Promise((resolve, reject) => {
    const req = httpRequest(`${service.url}/state`, { headers: { Host: 'untrusted.example' } }, res => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject); req.end();
  });
  assert.equal(hostStatus, 403);
  assert.equal((await post(service.url, '/recover', {}, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(service.url, '/command', null)).status, 400);
  assert.equal((await post(service.url, '/command', { padding: 'x'.repeat(17000) })).status, 413);
  const malformed = await fetch(`${service.url}/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  const valid = await fetch(`${service.url}/state`, { headers: { Origin: 'http://localhost:3000' } });
  assert.equal(valid.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  assert.equal(valid.status, 200);
});

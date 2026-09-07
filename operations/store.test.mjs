import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openStore } from './store.mjs';

const booking = (overrides = {}) => ({ commandId: 'book-1', action: 'book', face: 1_000_000, priceTicks: 9950, side: 'buy', counterparty: 'Synthetic Counterparty', ...overrides });
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'operations-test-'));
  const path = join(directory, 'db.sqlite');
  let store = openStore(path);
  t.after(() => { store.close(); rmSync(directory, { recursive: true }); });
  return { get store() { return store; }, reopen() { store.close(); store = openStore(path); return store; }, path };
}

test('booking atomically persists trade, command receipt, outgoing message and history across reopen', t => {
  const f = fixture(t);
  const { trade } = f.store.command(booking());
  const store = f.reopen();
  assert.equal(store.state().trades[0].id, trade.id);
  assert.equal(store.state().messages.length, 1);
  assert.equal(store.state().events.length, 1);
  assert.equal(store.command(booking()).duplicate, true);
  assert.equal(store.state().trades.length, 1);
  assert.equal(store.state().messages.length, 1);
  assert.throws(() => store.command(booking({ face: 20 })), /different content/);
});

test('independent connections cannot both amend the same version', t => {
  const f = fixture(t);
  const other = openStore(f.path);
  t.after(() => other.close());
  const { trade } = f.store.command(booking());
  const amend = booking({ commandId: 'amend-1', action: 'amend', tradeId: trade.id, expectedVersion: 1, face: 2_000_000 });
  f.store.command(amend);
  assert.throws(() => other.command({ ...amend, commandId: 'amend-2', face: 3_000_000 }), /Conflict/);
  assert.equal(other.state().trades[0].face, 2_000_000);
  assert.equal(other.state().messages.length, 2);
  assert.equal(other.state().events.length, 2);
});

test('duplicate delivery has one remote receipt and preserves a verified confirmation', t => {
  const { store } = fixture(t);
  store.command(booking());
  const id = store.state().messages[0].id;
  store.deliver(id, 'duplicate');
  store.deliver(id, 'normal');
  store.deliver(id, 'mismatch');
  assert.equal(store.state().receiptCount, 1);
  assert.equal(store.state().counterparty.length, 1);
  assert.equal(store.state().trades[0].reconciliation, 'matched');
  assert.equal(store.state().messages[0].status, 'delivered');
});

test('counterparty commit without local acknowledgement recovers after reopening', t => {
  const f = fixture(t);
  f.store.command(booking());
  const id = f.store.state().messages[0].id;
  assert.throws(() => f.store.deliver(id, 'interrupt'), /Injected interruption/);
  assert.equal(f.store.state().counterparty.length, 1);
  assert.equal(f.store.state().trades[0].reconciliation, 'pending');
  assert.equal(f.store.state().messages[0].status, 'pending');
  const store = f.reopen();
  assert.deepEqual(store.recover(), { recovered: 1 });
  assert.equal(store.state().receiptCount, 1);
  assert.equal(store.state().trades[0].reconciliation, 'matched');
  assert.equal(store.state().messages[0].attempts, 2);
  assert.deepEqual(store.recover(), { recovered: 0 });
});

test('newest-first delivery never regresses either side, including a terminal cancellation', t => {
  const { store } = fixture(t);
  const { trade } = store.command(booking());
  store.command(booking({ action: 'amend', commandId: 'amend', tradeId: trade.id, expectedVersion: 1, face: 500 }));
  store.command({ action: 'cancel', commandId: 'cancel', tradeId: trade.id, expectedVersion: 2 });
  const messages = store.state().messages;
  for (const message of messages) store.deliver(message.id);
  assert.equal(store.state().trades[0].version, 3);
  assert.equal(store.state().trades[0].status, 'cancelled');
  assert.equal(store.state().counterparty[0].version, 3);
  assert.equal(store.state().counterparty[0].status, 'cancelled');
  assert.equal(store.state().trades[0].reconciliation, 'matched');
  assert.equal(store.state().messages.every(message => message.status === 'delivered'), true);
  assert.throws(() => store.command(booking({ action: 'amend', commandId: 'bad', tradeId: trade.id, expectedVersion: 3 })), /cancelled/);
});

test('mismatch is visible and original retry repairs it; amendments invalidate old confirmations', t => {
  const { store } = fixture(t);
  const { trade } = store.command(booking());
  const id = store.state().messages[0].id;
  store.deliver(id, 'mismatch');
  assert.equal(store.state().trades[0].reconciliation, 'break');
  assert.equal(store.state().messages[0].status, 'pending');
  store.recover();
  assert.equal(store.state().trades[0].reconciliation, 'matched');
  store.command(booking({ commandId: 'amend', action: 'amend', tradeId: trade.id, expectedVersion: 1, priceTicks: 10000 }));
  store.deliver(id);
  assert.equal(store.state().trades[0].reconciliation, 'pending');
  assert.equal(store.state().trades[0].confirmedVersion, null);
  store.recover();
  assert.equal(store.state().trades[0].confirmedVersion, 2);
});

test('invalid commands have no partial effects, and missing messages are rejected', t => {
  const { store } = fixture(t);
  for (const override of [{ face: -1 }, { face: 1.5 }, { face: Infinity }, { priceTicks: 0 }, { priceTicks: 9.5 }, { side: 'short' }, { counterparty: ' ' }, { action: 'unknown' }, { commandId: '' }]) {
    assert.throws(() => store.command(booking(override)));
  }
  assert.throws(() => store.command(null));
  assert.throws(() => store.deliver('missing'), /not found/);
  assert.throws(() => store.deliver('missing', 'unknown'), /Unknown delivery/);
  assert.deepEqual(store.state(), { trades: [], messages: [], counterparty: [], receiptCount: 0, events: [] });
});

test('event snapshots preserve past state without mutating current state', t => {
  const { store } = fixture(t);
  const { trade } = store.command(booking());
  store.command(booking({ commandId: 'amend', action: 'amend', tradeId: trade.id, expectedVersion: 1, face: 42 }));
  const state = store.state();
  assert.equal(state.events[0].snapshot[0].face, 1_000_000);
  assert.equal(state.events[1].snapshot[0].face, 42);
  state.events[0].snapshot[0].face = 99;
  assert.equal(store.state().trades[0].face, 42);
});

test('transaction preserves the original error when rollback also throws', t => {
  const f = fixture(t);
  const { trade } = f.store.command(booking());
  const originalExec = DatabaseSync.prototype.exec;
  DatabaseSync.prototype.exec = function (sql) {
    const result = originalExec.call(this, sql);
    if (sql === 'ROLLBACK') throw new Error('injected rollback failure');
    return result;
  };
  try {
    assert.throws(
      () => f.store.command(booking({ action: 'amend', commandId: 'stale', tradeId: trade.id, expectedVersion: 0 })),
      error => error.message.includes('Conflict:') && !error.message.includes('rollback'),
    );
  } finally {
    DatabaseSync.prototype.exec = originalExec;
  }
  assert.equal(f.store.command(booking({ action: 'amend', commandId: 'valid', tradeId: trade.id, expectedVersion: 1 })).trade.version, 2);
});

test('invalid confirmation settles instead of remaining pending forever', t => {
  const f = fixture(t);
  const { trade } = f.store.command(booking());
  const message = f.store.state().messages.find(item => item.tradeId === trade.id && item.version === 1);
  const database = new DatabaseSync(f.path);
  database.prepare('UPDATE messages SET version=? WHERE id=?').run(2, message.id);
  database.close();
  const store = f.store;
  store.deliver(message.id);
  const state = store.state();
  assert.equal(state.messages.find(item => item.id === message.id).status, 'delivered');
  assert.equal(state.events.at(-1).kind, 'invalid-confirmation');
  assert.deepEqual(store.recover(), { recovered: 0 });
});

import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

export class OperationError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const fail = (message, status) => { throw new OperationError(message, status); };
const canonical = value => JSON.stringify(value, Object.keys(value).sort());

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS trades(id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS commands(id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, result TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, trade_id TEXT NOT NULL, version INTEGER NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS counterparty(id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL, trade_id TEXT, detail TEXT NOT NULL, snapshot TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);
  `);
  const allTrades = () => db.prepare('SELECT data FROM trades ORDER BY rowid DESC').all().map(r => JSON.parse(r.data));
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) {
      try { db.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }
  function event(kind, tradeId, detail) {
    db.prepare('INSERT INTO events(at,kind,trade_id,detail,snapshot) VALUES(?,?,?,?,?)')
      .run(new Date().toISOString(), kind, tradeId, detail, JSON.stringify(allTrades()));
  }
  function getTrade(id) {
    const row = db.prepare('SELECT data FROM trades WHERE id=?').get(id);
    if (!row) fail('Trade not found.', 404);
    return JSON.parse(row.data);
  }
  const saveTrade = trade => db.prepare('INSERT INTO trades(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(trade.id, JSON.stringify(trade));
  function economics(input) {
    if (!['buy', 'sell'].includes(input.side)) fail('Choose buy or sell.');
    if (!Number.isSafeInteger(input.face) || input.face <= 0 || input.face > 1_000_000_000) fail('Face must be a whole dollar amount from 1 to 1,000,000,000.');
    if (!Number.isInteger(input.priceTicks) || input.priceTicks <= 0 || input.priceTicks > 20000) fail('Price must be between 0.01 and 200.00.');
    if (typeof input.counterparty !== 'string' || !input.counterparty.trim() || input.counterparty.length > 80) fail('Counterparty is required (maximum 80 characters).');
    return { side: input.side, face: input.face, priceTicks: input.priceTicks, counterparty: input.counterparty.trim() };
  }
  function command(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Expected a command object.');
    if (typeof input.commandId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(input.commandId)) fail('A valid command ID is required.');
    if (!['book', 'amend', 'cancel'].includes(input.action)) fail('Unknown command.');
    const fingerprint = canonical(input);
    return transaction(() => {
      const old = db.prepare('SELECT * FROM commands WHERE id=?').get(input.commandId);
      if (old) {
        if (old.fingerprint !== fingerprint) fail('Command ID already used for different content.', 409);
        return { trade: JSON.parse(old.result), duplicate: true };
      }
      let trade;
      if (input.action === 'book') {
        trade = { id: randomUUID(), security: 'SYNTH FNMA 30Y', ...economics(input), version: 1, status: 'booked', reconciliation: 'pending', confirmedVersion: null };
      } else {
        if (typeof input.tradeId !== 'string') fail('Trade ID is required.');
        trade = getTrade(input.tradeId);
        if (!Number.isInteger(input.expectedVersion) || trade.version !== input.expectedVersion) fail(`Conflict: this trade is now version ${trade.version}. Reload the edit before saving.`, 409);
        if (trade.status === 'cancelled') fail('A cancelled trade cannot be changed.', 409);
        trade = { ...trade, ...(input.action === 'amend' ? economics(input) : {}), version: trade.version + 1, status: input.action === 'cancel' ? 'cancelled' : 'booked', reconciliation: 'pending', confirmedVersion: null };
      }
      saveTrade(trade);
      const messageId = randomUUID();
      db.prepare('INSERT INTO messages(id,trade_id,version,payload) VALUES(?,?,?,?)').run(messageId, trade.id, trade.version, JSON.stringify(trade));
      db.prepare('INSERT INTO commands(id,fingerprint,result) VALUES(?,?,?)').run(input.commandId, fingerprint, JSON.stringify(trade));
      event(input.action, trade.id, `Version ${trade.version} committed with outgoing message ${messageId.slice(0,8)}.`);
      return { trade, duplicate: false };
    });
  }
  // The counterparty commits independently before the local acknowledgement.
  function receive(message) {
    return transaction(() => {
      const receipt = db.prepare('SELECT payload FROM receipts WHERE id=?').get(message.id);
      if (receipt) return { payload: JSON.parse(receipt.payload), duplicate: true };
      const payload = JSON.parse(message.payload);
      const row = db.prepare('SELECT data FROM counterparty WHERE id=?').get(payload.id);
      const previous = row ? JSON.parse(row.data) : null;
      if (!previous || payload.version > previous.version) {
        db.prepare('INSERT INTO counterparty(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(payload.id, JSON.stringify(payload));
      }
      db.prepare('INSERT INTO receipts(id,payload) VALUES(?,?)').run(message.id, message.payload);
      return { payload, duplicate: false };
    });
  }
  function acknowledge(message, payload) {
    return transaction(() => {
      const trade = getTrade(message.trade_id);
      if (payload.version !== message.version || payload.version > trade.version) {
        db.prepare("UPDATE messages SET status='delivered' WHERE id=?").run(message.id);
        event('invalid-confirmation', trade.id, `Confirmation for version ${payload.version} does not correspond to a message the counterparty could have received.`);
        return;
      }
      if (payload.version < trade.version) {
        db.prepare("UPDATE messages SET status='delivered' WHERE id=?").run(message.id);
        event('stale-confirmation', trade.id, `Ignored confirmation for version ${payload.version}; current version is ${trade.version}.`);
        return;
      }
      const matches = payload.version === trade.version && ['face', 'priceTicks', 'side', 'counterparty', 'status'].every(key => payload[key] === trade[key]);
      // A corrupt duplicate must not undo a previously verified confirmation.
      if (trade.reconciliation === 'matched' && !matches) {
        event('rejected-confirmation', trade.id, 'Conflicting duplicate rejected; verified state retained.');
        return;
      }
      trade.reconciliation = matches ? 'matched' : 'break';
      trade.confirmedVersion = matches ? trade.version : null;
      saveTrade(trade);
      db.prepare('UPDATE messages SET status=? WHERE id=?').run(matches ? 'delivered' : 'pending', message.id);
      event(matches ? 'confirmed' : 'reconciliation-break', trade.id, matches ? `Version ${trade.version} reconciled with counterparty.` : 'Confirmation economics do not match. Retry the original message to reconcile.');
    });
  }
  function deliver(id, mode = 'normal') {
    if (!['normal', 'duplicate', 'interrupt', 'mismatch'].includes(mode)) fail('Unknown delivery mode.');
    if (typeof id !== 'string') fail('Message ID is required.');
    const message = db.prepare('SELECT * FROM messages WHERE id=?').get(id);
    if (!message) fail('Message not found.', 404);
    transaction(() => {
      db.prepare('UPDATE messages SET attempts=attempts+1 WHERE id=?').run(id);
      event('delivery', message.trade_id, `${mode} delivery of version ${message.version}.`);
    });
    const received = receive(message);
    if (mode === 'interrupt') {
      transaction(() => {
        db.prepare("UPDATE messages SET status='pending' WHERE id=?").run(id);
        event('interrupted', message.trade_id, 'Counterparty committed. Local acknowledgement interrupted. Retry is safe, including after a service restart.');
      });
      fail('Injected interruption after counterparty commit. Message remains pending; recover to acknowledge it.', 503);
    }
    acknowledge(message, mode === 'mismatch' ? { ...received.payload, priceTicks: received.payload.priceTicks + 1 } : received.payload);
    if (mode === 'duplicate') {
      acknowledge(message, receive(message).payload);
      transaction(() => event('duplicate-suppressed', message.trade_id, 'Same message delivered twice; counterparty applied it once.'));
    } else if (received.duplicate) {
      transaction(() => event('retry-recovered', message.trade_id, 'Existing counterparty receipt reused; no second business effect.'));
    }
    return { duplicate: received.duplicate };
  }
  function recover() {
    const pending = db.prepare("SELECT id FROM messages WHERE status='pending' ORDER BY rowid").all();
    for (const message of pending) deliver(message.id);
    return { recovered: pending.length };
  }
  function state() {
    return {
      trades: allTrades(),
      messages: db.prepare('SELECT id,trade_id AS tradeId,version,status,attempts FROM messages ORDER BY rowid DESC').all(),
      counterparty: db.prepare('SELECT data FROM counterparty ORDER BY rowid DESC').all().map(r => JSON.parse(r.data)),
      receiptCount: db.prepare('SELECT count(*) AS count FROM receipts').get().count,
      events: db.prepare('SELECT seq,at,kind,trade_id AS tradeId,detail,snapshot FROM events ORDER BY seq').all().map(r => ({ ...r, snapshot: JSON.parse(r.snapshot) })),
    };
  }
  return { command, deliver, recover, state, close: () => db.close() };
}

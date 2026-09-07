'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Trade = {
  id: string; security: string; side: 'buy' | 'sell'; face: number; priceTicks: number;
  counterparty: string; version: number; status: 'booked' | 'cancelled';
  reconciliation: 'pending' | 'matched' | 'break'; confirmedVersion: number | null;
};
type Message = { id: string; tradeId: string; version: number; status: string; attempts: number };
type Incident = { seq: number; at: string; kind: string; tradeId: string | null; detail: string; snapshot: Trade[] };
type State = { trades: Trade[]; messages: Message[]; counterparty: Trade[]; receiptCount: number; events: Incident[] };
type Draft = { face: string; price: string; side: 'buy' | 'sell'; counterparty: string };
const API = process.env.NEXT_PUBLIC_OPERATIONS_API ?? 'http://127.0.0.1:4318';
const initialDraft: Draft = { face: '1000000', price: '99.50', side: 'buy', counterparty: 'Northstar Securities' };
const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
const shortId = (id: string) => id.slice(0, 8).toUpperCase();

async function request<T = unknown>(path: string, body?: object) {
  const response = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(6000),
  });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? 'The operation failed.');
  return result as T;
}

export function OperationsApp() {
  const [state, setState] = useState<State | null>(null);
  const [connected, setConnected] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const refreshVersion = useRef(0);
  const refreshing = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [editing, setEditing] = useState<Trade | null>(null);
  const [replay, setReplay] = useState<number | null>(null);
  const [filter, setFilter] = useState('all');
  // Keep the same command ID after an uncertain response so retrying cannot book twice.
  const pendingCommand = useRef<{ fingerprint: string; id: string } | null>(null);
  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    refreshing.current = true;
    try {
      const next = await request<State>('/state');
      if (version === refreshVersion.current) { setState(next); setConnected(true); }
    } catch { if (version === refreshVersion.current) setConnected(false); }
    finally { if (version === refreshVersion.current) refreshing.current = false; }
  }, []);
  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0);
    const timer = setInterval(() => { if (!lock.current && !refreshing.current) void refresh(); }, 2000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [refresh]);

  async function perform(path: string, body: object, success: string, onSuccess?: (result: { trade?: Trade }) => void): Promise<boolean> {
    if (lock.current || replay !== null) return false;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try { const result = await request<{ trade?: Trade }>(path, body); onSuccess?.(result); setNotice(success); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not complete the operation.'); return false; }
    finally { await refresh(); lock.current = false; setBusy(false); }
  }
  const replayEvent = state?.events.find(event => event.seq === replay);
  const trades = replayEvent?.snapshot ?? state?.trades ?? [];
  const selected = trades.find(trade => trade.id === selectedId) ?? trades[0];
  const pending = state?.messages.filter(message => message.status === 'pending') ?? [];
  const selectedMessages = state?.messages.filter(message => message.tradeId === selected?.id) ?? [];
  const latestMessage = selectedMessages[0];
  const active = trades.filter(trade => trade.status !== 'cancelled');
  const disabled = busy || !connected || replay !== null;
  const events = state?.events.filter(event => filter !== 'selected' || event.tradeId === selected?.id) ?? [];
  const latestEdit = state?.trades.find(trade => trade.id === editing?.id);
  const conflict = editing && latestEdit && latestEdit.version !== editing.version;

  function startEdit(trade: Trade) {
    setEditing(trade);
    setDraft({ face: String(trade.face), price: (trade.priceTicks / 100).toFixed(2), side: trade.side, counterparty: trade.counterparty });
    setError(''); setNotice(''); pendingCommand.current = null;
  }
  async function submit() {
    const body = {
      action: editing ? 'amend' : 'book', ...(editing ? { tradeId: editing.id, expectedVersion: editing.version } : {}),
      side: draft.side, face: Number(draft.face), priceTicks: Math.round(Number(draft.price) * 100), counterparty: draft.counterparty,
    };
    const fingerprint = JSON.stringify(body);
    if (pendingCommand.current?.fingerprint !== fingerprint) pendingCommand.current = { fingerprint, id: crypto.randomUUID() };
    if (await perform('/command', { ...body, commandId: pendingCommand.current.id }, editing ? 'Amendment saved. Deliver its confirmation to reconcile.' : 'Trade booked. Its confirmation is ready for delivery.', result => { if (result.trade) setSelectedId(result.trade.id); })) {
      pendingCommand.current = null; setEditing(null); setDraft(initialDraft);
    }
  }
  async function cancel() {
    if (!selected) return;
    await perform('/command', { action: 'cancel', tradeId: selected.id, expectedVersion: selected.version, commandId: crypto.randomUUID() }, 'Trade cancelled. Deliver its cancellation confirmation to reconcile.');
  }
  const deliver = (id: string, mode: string) => perform('/deliver', { messageId: id, mode }, mode === 'duplicate' ? 'Duplicate suppressed. One counterparty receipt per message.' : mode === 'mismatch' ? 'Mismatched confirmation delivered. Inspect reconciliation.' : 'Confirmation delivered.');

  return <main className="ops">
    <header className="ops-header">
      <div className="ops-brand"><span className="ops-mark">↗</span><div><strong>FIELD STUDY <span>/ OPERATIONS</span></strong><small>SYNTHETIC AGENCY MBS · LOCAL LAB</small></div></div>
      <span className={`ops-connection ${connected ? 'online' : ''}`}><i />{connected ? 'Service connected' : 'Service offline'}</span>
    </header>
    <div className="ops-heading"><div><p className="ops-eyebrow">BUILD → BREAK → RECOVER</p><h1>Trade operations lab<span>.</span></h1><p>Book a trade. Interrupt a confirmation. Prove recovery.</p></div><button className="ops-primary" disabled={disabled || pending.length === 0} onClick={() => void perform('/recover', {}, 'Pending deliveries recovered. Counterparty receipts reused where available.')}>Recover pending <span>↗</span></button></div>
    {!connected && <section className="ops-offline" role="status"><strong>Start the local operations service</strong><p>Run <code>npm run operations:server</code> in this project. This page reconnects automatically. {state ? 'Showing the last received state; writes are disabled.' : 'Trade data will appear when the service connects.'}</p></section>}
    <div className="ops-feedback" aria-live="polite">{error ? <p className="ops-error" role="alert">{error}</p> : notice ? <p className="ops-success">{notice}</p> : <p>Delivery is manual so you can control event order and inspect every failure.</p>}</div>
    <section className="ops-metrics" aria-label="Operations summary">
      <div><span>ACTIVE TRADES</span><strong>{active.length.toString().padStart(2, '0')}</strong><small>{trades.filter(trade => trade.status === 'cancelled').length} cancelled</small></div>
      <div><span>NET PRINCIPAL</span><strong>{money(active.reduce((total, trade) => total + Math.round(trade.face * trade.priceTicks / 100) / 100 * (trade.side === 'buy' ? 1 : -1), 0))}</strong><small>Synthetic USD exposure</small></div>
      <div><span>RECONCILIATION</span><strong className={trades.some(trade => trade.reconciliation === 'break') ? 'ops-red' : 'ops-green'}>{trades.filter(trade => trade.reconciliation === 'matched').length}<em> / {trades.length}</em></strong><small>{trades.filter(trade => trade.reconciliation === 'break').length} breaks · {trades.filter(trade => trade.reconciliation === 'pending').length} awaiting confirmation</small></div>
      <div><span>{replay === null ? 'PENDING DELIVERIES' : 'HISTORICAL VIEW'}</span><strong>{replay === null ? String(pending.length).padStart(2, '0') : `#${replay}`}</strong><small>{replay === null ? `${state?.receiptCount ?? 0} unique counterparty receipts` : 'Trade snapshots at this event'}</small></div>
    </section>
    {replay !== null && <div className="ops-replay-banner" role="status">Viewing event #{replay}: {replayEvent?.kind}. Writes are disabled. <button onClick={() => setReplay(null)}>Return to live</button></div>}
    <div className="ops-workspace">
      <section className="ops-panel ops-ticket"><div className="ops-panel-heading"><h2>{editing ? 'Amend trade' : 'Book a trade'}</h2><span>{editing ? `v${editing.version}` : '01 / CAPTURE'}</span></div>
        <form onSubmit={event => { event.preventDefault(); void submit(); }}>
          <div className="ops-security"><span>AGENCY MBS</span><strong>SYNTH FNMA 30Y</strong><small>Synthetic instrument · USD</small></div>
          <label>Side<select disabled={disabled} value={draft.side} onChange={event => setDraft({ ...draft, side: event.target.value as Draft['side'] })}><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
          <label>Face amount (USD)<input disabled={disabled} type="number" min="1" max="1000000000" step="1" required value={draft.face} onChange={event => setDraft({ ...draft, face: event.target.value })} /></label>
          <label>Price (% of face)<input disabled={disabled} type="number" min="0.01" max="200" step="0.01" required value={draft.price} onChange={event => setDraft({ ...draft, price: event.target.value })} /></label>
          <label>Counterparty<input disabled={disabled} required maxLength={80} value={draft.counterparty} onChange={event => setDraft({ ...draft, counterparty: event.target.value })} /></label>
          {conflict && <p className="ops-error">Another session saved v{latestEdit.version}. This edit still uses v{editing.version}. <button type="button" onClick={() => startEdit(latestEdit)}>Reload latest edit</button></p>}
          <button className="ops-primary" disabled={disabled} type="submit">{busy ? 'Processing…' : editing ? 'Save amendment' : 'Book trade'} <span>→</span></button>
          {editing && <button type="button" disabled={busy} onClick={() => { setEditing(null); setDraft(initialDraft); pendingCommand.current = null; }}>Discard edit</button>}
        </form>
      </section>
      <section className="ops-panel ops-blotter"><div className="ops-panel-heading"><h2>Trade blotter</h2><span>{replay === null ? 'LIVE STATE' : 'REPLAY STATE'}</span></div>
        <div className="ops-table-wrap" tabIndex={0} role="region" aria-label="Trade blotter"><table><thead><tr><th>Trade / counterparty</th><th>Side / face</th><th>Price</th><th>State</th><th>Reconciliation</th></tr></thead><tbody>
          {trades.map(trade => <tr key={trade.id} className={selected?.id === trade.id ? 'selected' : ''}><td><button className="ops-trade-link" onClick={() => setSelectedId(trade.id)} aria-pressed={selected?.id === trade.id}>{shortId(trade.id)} <small>v{trade.version}</small></button><small>{trade.counterparty}</small></td><td><strong>{trade.side.toUpperCase()}</strong><small>{money(trade.face)}</small></td><td>{(trade.priceTicks / 100).toFixed(2)}</td><td><span className="ops-badge">{trade.status}</span></td><td><span className={`ops-badge ${trade.reconciliation}`}>{trade.reconciliation}</span></td></tr>)}
        </tbody></table>{!trades.length && <div className="ops-empty"><strong>Your first trade starts here.</strong><p>Book a synthetic trade to create its outgoing confirmation and audit trail.</p></div>}</div>
        {selected && <div className="ops-selection"><div><span className="ops-eyebrow">SELECTED TRADE</span><h3>{shortId(selected.id)} <small>/ version {selected.version}</small></h3><p>{selected.security} · {selected.confirmedVersion ? `Confirmed version ${selected.confirmedVersion}` : 'Awaiting matching confirmation'}</p></div><div className="ops-actions"><button disabled={disabled || selected.status === 'cancelled'} onClick={() => startEdit(selected)}>Amend</button><button disabled={disabled || selected.status === 'cancelled'} onClick={() => void cancel()}>Cancel trade</button></div></div>}
      </section>
      <section className="ops-panel ops-faults"><div className="ops-panel-heading"><h2>Delivery controls</h2><span>02 / BREAK & RECOVER</span></div><p>Target: {selected ? `${shortId(selected.id)} · latest version` : 'select a trade'}. Delay a message by leaving it pending, then deliver versions in any order below.</p>
        <div className="ops-fault-buttons"><button disabled={disabled || !latestMessage} onClick={() => latestMessage && void deliver(latestMessage.id, 'normal')}><strong>Deliver confirmation <span>↗</span></strong><small>Send once and reconcile.</small></button><button disabled={disabled || !latestMessage} onClick={() => latestMessage && void deliver(latestMessage.id, 'duplicate')}><strong>Send duplicate <span>×2</span></strong><small>Two deliveries, one business effect.</small></button><button className="ops-danger" disabled={disabled || !latestMessage || latestMessage.status !== 'pending'} onClick={() => latestMessage && void deliver(latestMessage.id, 'interrupt')}><strong>Interrupt delivery <span>Ⅱ</span></strong><small>Commit remotely, lose acknowledgement.</small></button><button disabled={disabled || !latestMessage || latestMessage.status !== 'pending'} onClick={() => latestMessage && void deliver(latestMessage.id, 'mismatch')}><strong>Mismatch confirmation <span>≠</span></strong><small>Change the received price by 0.01.</small></button></div>
        {replay === null && <div className="ops-queue"><h3>Selected trade’s outgoing messages</h3>{selectedMessages.length ? selectedMessages.map(message => <div key={message.id}><span><strong>v{message.version}</strong> · {message.status}<small>{shortId(message.id)} · {message.attempts} attempts</small></span><button disabled={disabled} onClick={() => void deliver(message.id, 'normal')}>{message.status === 'pending' ? 'Deliver' : 'Redeliver'} v{message.version}</button></div>) : <p>No outgoing messages yet.</p>}</div>}
      </section>
      <section className="ops-panel ops-timeline"><div className="ops-panel-heading"><h2>Incident timeline</h2><label className="ops-filter">Show<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All trades</option><option value="selected">Selected trade</option></select></label></div><p>Select an event to inspect the trade state at that moment.</p>
        <div className="ops-event-list">{[...events].reverse().map(event => <button key={event.seq} className={`ops-event ${replay === event.seq ? 'current' : ''}`} onClick={() => setReplay(event.seq)} disabled={busy}><span className={`ops-event-dot ${event.kind === 'interrupted' || event.kind === 'reconciliation-break' ? 'warning' : ''}`} /><span><strong>{event.kind.replaceAll('-', ' ')} <small>#{event.seq}</small></strong><span>{event.detail}</span><small>{new Date(event.at).toLocaleTimeString()} · {event.tradeId ? shortId(event.tradeId) : 'SYSTEM'}</small></span><b>↗</b></button>)}{!events.length && <div className="ops-empty"><strong>A timeline you can replay.</strong><p>Each action records the resulting trade state here.</p></div>}</div>
      </section>
    </div>
    <footer className="ops-footer"><span>CODING INTELLIGENCE FIELD STUDY</span><span>Synthetic data · Local persistence · Manual delivery</span></footer>
  </main>;
}

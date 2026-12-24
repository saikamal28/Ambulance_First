// Server-backed store for what the Operations dashboard records while it works a booking
// (call logs, quote versions, allocations, provider offers, exceptions, "no vehicle" cases,
// timeline notes, drafts and the Ops-only fields of each booking). Stored in af_ops_records
// through /api/v1/ops/records and shared live by every operator.
//
// Writes update the local copy at once and are sent a moment later. A form that says "saved"
// waits for confirmOpsRecords(), which throws when the server did not store the change; the
// local copy is then replaced by what the server really holds. A change made by another
// operator arrives as a realtime 'ops.changed' message and is pulled again.

import { authed, apiSignedIn } from './afApiSession';
import { AF_BUS_ERROR_EVENT, AF_REALTIME_EVENT } from './afBus';

export type OpsKind =
  | 'BOOKING_OPS' | 'CALL_LOG' | 'QUOTE' | 'ALLOCATION' | 'PROVIDER_OFFER' | 'EXCEPTION'
  | 'FLEET_CASE' | 'TIMELINE_EVENT' | 'DRAFT'
  | 'VERIFICATION_APPLICATION' | 'MEDICINE_AUDIT' | 'PRICING_VERSION' | 'PROVIDER_PROFILE' | 'VERIFICATION_SUBJECT'
  | 'SOS' | 'VEHICLE_CHECK';

export interface OpsRecord<T = unknown> {
  kind: OpsKind;
  id: string;
  bookingId?: string | null;
  data: T;
  updatedAt?: string;
  updatedBy?: string | null;
}

const key = (kind: OpsKind, id: string) => `${kind}:${id}`;

const state = {
  records: new Map<string, OpsRecord>(),
  /** JSON last sent to / received from the server, per record. */
  synced: new Map<string, string>(),
  /** Records sent but not yet confirmed: a reload keeps the local copy. */
  pending: new Set<string>(),
  version: 0,
  loading: null as Promise<void> | null,
  loadedOnce: false,
  listeners: new Set<() => void>(),
  started: false,
};

function changed() {
  state.version += 1;
  for (const fn of [...state.listeners]) fn();
}

function reportError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.warn('opsRecords:', message);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AF_BUS_ERROR_EVENT, { detail: message }));
}

/** Bumps on every change; the repository re-reads its collections when it moves. */
export const opsRecordsVersion = () => state.version;

export function subscribeOpsRecords(fn: () => void): () => void {
  state.listeners.add(fn);
  return () => state.listeners.delete(fn);
}

/** Loads every record from the server (once, then on realtime changes). */
export function loadOpsRecords(force = false): Promise<void> {
  if (!apiSignedIn()) return Promise.resolve();
  start();
  if (state.loading) return state.loading;
  if (state.loadedOnce && !force) return Promise.resolve();
  state.loading = (async () => {
    try {
      const res = await authed<{ records: OpsRecord[] }>('GET', '/api/v1/ops/records');
      const next = new Map<string, OpsRecord>();
      for (const r of res.records ?? []) next.set(key(r.kind, r.id), r);
      for (const k of state.pending) {
        const local = state.records.get(k);
        if (local) next.set(k, local);
      }
      const before = JSON.stringify([...state.records.values()].map((r) => r.data));
      state.records = next;
      state.synced = new Map([...next].filter(([k]) => !state.pending.has(k)).map(([k, r]) => [k, JSON.stringify(r.data)]));
      state.loadedOnce = true;
      if (JSON.stringify([...next.values()].map((r) => r.data)) !== before) changed();
    } catch (error) {
      reportError(error);
    } finally {
      state.loading = null;
    }
  })();
  return state.loading;
}

function start() {
  if (state.started || typeof window === 'undefined') return;
  state.started = true;
  window.addEventListener(AF_REALTIME_EVENT, (e) => {
    const msg = (e as CustomEvent).detail as { type?: string };
    if (msg?.type === 'ops.changed') void loadOpsRecords(true);
  });
}

/** Forgets everything (sign-out). */
export function resetOpsRecords() {
  state.records.clear();
  state.synced.clear();
  state.pending.clear();
  state.loadedOnce = false;
  state.loading = null;
  queue = [];
  failed = null;
  changed();
}

export function opsRecords<T>(kind: OpsKind): OpsRecord<T>[] {
  return [...state.records.values()].filter((r) => r.kind === kind) as OpsRecord<T>[];
}

let queue: OpsRecord[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
/** The send in progress, so a caller can wait for it. */
let sending: Promise<void> = Promise.resolve();
/** The last refused save that nobody has been told about by confirmOpsRecords() yet. */
let failed: unknown = null;
/** While above 0 nothing is sent: a booking change goes to the server first (see holdOpsRecords). */
let holds = 0;

function flush(): Promise<void> {
  flushTimer = null;
  sending = sending.then(sendQueue);
  return sending;
}

async function sendQueue() {
  const batch = queue;
  queue = [];
  if (!batch.length || !apiSignedIn()) return;
  let refused = false;
  for (let i = 0; i < batch.length; i += 200) {
    const part = batch.slice(i, i + 200);
    // Snapshot now: a page may change a record while this request is in flight, and that
    // later change must still count as unsent.
    const sent = part.map((r) => JSON.stringify(r.data));
    try {
      await authed('POST', '/api/v1/ops/records', {
        records: part.map((r, j) => ({ kind: r.kind, id: r.id, bookingId: r.bookingId ?? null, data: JSON.parse(sent[j]) })),
      });
      part.forEach((r, j) => {
        const k = key(r.kind, r.id);
        state.synced.set(k, sent[j]);
        if (JSON.stringify(state.records.get(k)?.data) === sent[j]) state.pending.delete(k);
      });
    } catch (error) {
      for (const r of part) state.pending.delete(key(r.kind, r.id));
      failed = error;
      refused = true;
      reportError(error);
    }
  }
  if (refused) await reloadFromServer();
}

/** Drops unsaved changes from the local copy and shows what the server holds. */
async function reloadFromServer() {
  await state.loading;
  // The caller's objects were changed in place, so the comparison in loadOpsRecords would miss some: always announce.
  await loadOpsRecords(true);
  changed();
}

/**
 * Keeps queued records back until the returned function is called. Operations changes a booking and its
 * own records together: the booking goes first, and `release(false)` drops the records when it was refused.
 */
export function holdOpsRecords(): (keep: boolean) => Promise<void> {
  holds += 1;
  let done = false;
  return async (keep) => {
    if (done) return;
    done = true;
    holds -= 1;
    if (!keep) {
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = null;
      for (const r of queue) state.pending.delete(key(r.kind, r.id));
      queue = [];
      await reloadFromServer();
    } else if (queue.length && !flushTimer && holds === 0) {
      flushTimer = setTimeout(() => void flush(), 50);
    }
  };
}

/** Waits until every queued record is stored in the database; throws the server's reason when one was not. */
export async function confirmOpsRecords(): Promise<void> {
  await flushOpsRecords();
  if (failed) {
    const error = failed;
    failed = null;
    throw error instanceof Error ? error : new Error(String(error));
  }
}

/**
 * Replaces the local copy of one kind with `items` and sends the ones that changed.
 * Items missing from the list are left on the server (records are never deleted, except drafts).
 */
export function saveOpsRecords<T extends object>(kind: OpsKind, items: { id: string; bookingId?: string | null; data: T }[]) {
  if (!apiSignedIn()) return;
  let any = false;
  for (const item of items) {
    const k = key(kind, item.id);
    const json = JSON.stringify(item.data);
    if (state.synced.get(k) === json) continue;
    // Keep the caller's object as the stored copy (pages hold references to it); flush()
    // snapshots it when sending.
    const existing = state.records.get(k);
    const rec: OpsRecord = existing ?? { kind, id: item.id, bookingId: item.bookingId ?? null, data: item.data };
    rec.data = item.data;
    if (item.bookingId !== undefined) rec.bookingId = item.bookingId;
    state.records.set(k, rec);
    state.pending.add(k);
    queue = [...queue.filter((q) => key(q.kind, q.id) !== k), rec];
    any = true;
  }
  if (any && !flushTimer && holds === 0) flushTimer = setTimeout(() => void flush(), 50);
}

/** Waits until queued writes have been sent (tests, sign-out). */
export async function flushOpsRecords() {
  if (flushTimer) clearTimeout(flushTimer);
  await flush();
}

export async function deleteOpsDraft(id: string) {
  if (!apiSignedIn()) return;
  await authed('DELETE', `/api/v1/ops/records/DRAFT/${encodeURIComponent(id)}`);
  state.records.delete(key('DRAFT', id));
  state.synced.delete(key('DRAFT', id));
}

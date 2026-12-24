// Bookings shared by all five apps, behind one small interface.
//
// Demo mode (no VITE_AF_API_BASE_URL, or not signed in through the API): the Flutter apps store
// canonical bookings with SharedPreferences, which on Flutter web is localStorage key
// `flutter.af_bus_bookings_v1` holding a JSON-encoded string. When the mobile web build is served
// from the same origin as this dashboard (`npm run dev` serves it at /mobile/), both read and write
// the same record, so a booking flows between all five apps.
//
// API mode (signed in through the API): the same functions work on an in-memory copy of
// GET /api/v1/bookings. Writes show at once and go to the server in the background (PATCH with
// baseRevision; a revision conflict reloads the booking and applies the change again). Changes from
// other apps arrive over the realtime WebSocket, with a slow poll as a fallback. Callers do not change.

import type { AfBooking, AfEvent } from './afContract';
import { AfApiError } from './afApi';
import { apiSignedIn, authed, realtimeUrl } from './afApiSession';

export const AF_BUS_KEY = 'flutter.af_bus_bookings_v1';
export const AF_BUS_ERROR_EVENT = 'af:bus-error';
/** Every realtime message from the server (ops.changed, notification, setting.changed, location, ...). */
export const AF_REALTIME_EVENT = 'af:realtime';

interface BusDocument { schema: 'af.booking/v1'; bookings: AfBooking[] }

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ demo mode (localStorage)

function readLocal(): AfBooking[] {
  const raw = storage()?.getItem(AF_BUS_KEY);
  if (!raw) return [];
  try {
    // SharedPreferences web stores jsonEncode(stringValue): decode twice.
    const inner = JSON.parse(raw);
    const doc: BusDocument = typeof inner === 'string' ? JSON.parse(inner) : inner;
    return Array.isArray(doc?.bookings) ? doc.bookings : [];
  } catch (error) {
    console.warn('afBus: ignoring unreadable shared store', error);
    return [];
  }
}

function writeLocal(bookings: AfBooking[]) {
  const doc: BusDocument = { schema: 'af.booking/v1', bookings };
  storage()?.setItem(AF_BUS_KEY, JSON.stringify(JSON.stringify(doc)));
}

// ------------------------------------------------------------------ API mode (server)

const remote = {
  bookings: [] as AfBooking[],
  started: false,
  socket: null as WebSocket | null,
  poll: null as ReturnType<typeof setInterval> | null,
  listeners: new Set<() => void>(),
  firstLoad: null as Promise<void> | null,
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function emit() {
  for (const fn of [...remote.listeners]) fn();
}

function reportError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.warn('afBus:', message);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AF_BUS_ERROR_EVENT, { detail: message }));
}

/** For a form without its own error line: shows why a save failed in the banner at the top of the screen. */
export function showSaveError(error: unknown) {
  reportError(error);
}

function putRemote(b: AfBooking, replaceId?: string) {
  const without = remote.bookings.filter((x) => x.id !== b.id && x.id !== replaceId);
  remote.bookings = [b, ...without].sort((a, z) => (a.createdAt < z.createdAt ? 1 : -1));
  emit();
}

export async function refreshBus(): Promise<void> {
  if (!apiSignedIn()) return;
  try {
    const res = await authed<{ bookings: AfBooking[] }>('GET', '/api/v1/bookings?limit=500');
    const next = res.bookings ?? [];
    if (JSON.stringify(next) !== JSON.stringify(remote.bookings)) {
      remote.bookings = next;
      emit();
    }
  } catch (error) {
    reportError(error);
  }
}

async function fetchOne(id: string): Promise<AfBooking | undefined> {
  try {
    const b = await authed<AfBooking>('GET', `/api/v1/bookings/${encodeURIComponent(id)}`);
    putRemote(b);
    return b;
  } catch (error) {
    reportError(error);
    return undefined;
  }
}

function openSocket() {
  if (remote.socket || typeof WebSocket === 'undefined' || !apiSignedIn()) return;
  try {
    const ws = new WebSocket(realtimeUrl());
    remote.socket = ws;
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(String(e.data));
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AF_REALTIME_EVENT, { detail: msg }));
        if (msg.type === 'booking.changed' && msg.booking) {
          const b = msg.booking as AfBooking;
          const mine = remote.bookings.find((x) => x.id === b.id);
          if (!mine || (mine.revision ?? 0) <= (b.revision ?? 0)) putRemote(b);
        }
      } catch {
        // ignore malformed messages
      }
    };
    ws.onclose = () => {
      remote.socket = null;
      // Token may have expired (close code 4401): reload (which refreshes it), then reconnect.
      if (remote.started) setTimeout(() => void refreshBus().then(openSocket), 5000);
    };
  } catch (error) {
    reportError(error);
  }
}

/** Resolves once the bookings have been loaded from the server (at once in demo mode). */
export function busReady(): Promise<void> {
  if (!apiSignedIn()) return Promise.resolve();
  startRemote();
  return remote.firstLoad ?? Promise.resolve();
}

function startRemote() {
  if (remote.started || !apiSignedIn()) return;
  remote.started = true;
  remote.firstLoad = refreshBus();
  openSocket();
  remote.poll = setInterval(() => void refreshBus(), 20000);
}

/** Stops API sync (on sign-out) and forgets the cached bookings. */
export function stopBus() {
  remote.started = false;
  if (remote.poll) clearInterval(remote.poll);
  remote.poll = null;
  remote.socket?.close();
  remote.socket = null;
  remote.bookings = [];
  remote.firstLoad = null;
  refused = null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Fields that differ between two bookings. Object sections (quote, trip, ...) are compared field by
 * field and only changed fields are sent; a removed field is sent as null. The copy we hold may be a
 * role's redacted view, and the server checks every field it is sent against what that role may change.
 */
export function bookingPatch(before: object, after: object): Record<string, unknown> {
  const a0 = before as Record<string, unknown>;
  const b0 = after as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(a0), ...Object.keys(b0)])) {
    const a = a0[key];
    const b = b0[key];
    if (same(a, b)) continue;
    if (isObject(a) && isObject(b)) {
      const section: Record<string, unknown> = {};
      for (const sub of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!same(a[sub], b[sub])) section[sub] = b[sub] ?? null;
      }
      out[key] = section;
    } else {
      out[key] = b ?? null;
    }
  }
  return out;
}

/** Booking changes on their way to the server, and the last one it refused. */
const outgoing = new Set<Promise<void>>();
let refused: unknown = null;

/** Waits for every booking change sent with updateBusBooking; throws the server's reason when one was refused. */
export async function confirmBusUpdates(): Promise<void> {
  while (outgoing.size) await Promise.all([...outgoing]);
  if (refused) {
    const error = refused;
    refused = null;
    throw error instanceof Error ? error : new Error(String(error));
  }
}

async function pushUpdate(id: string, mutate: (booking: AfBooking) => void, event: Omit<AfEvent, 'at'>, base: AfBooking) {
  let current: AfBooking | undefined = base;
  for (let attempt = 0; current && attempt < 3; attempt++) {
    const copy = clone(current);
    mutate(copy);
    try {
      const saved = await authed<AfBooking>('PATCH', `/api/v1/bookings/${encodeURIComponent(id)}`, {
        booking: bookingPatch(current, copy),
        baseRevision: current.revision ?? 1,
        event: { type: event.type, ...(event.note ? { note: event.note } : {}) },
      });
      putRemote(saved);
      return;
    } catch (error) {
      if (!(error instanceof AfApiError) || error.code !== 'REVISION_CONFLICT') {
        refused = error;
        reportError(error);
        await fetchOne(id); // show what the server really holds
        return;
      }
      current = await fetchOne(id); // someone else changed it: apply the change again on top
    }
  }
  refused = new Error('The booking was changed by someone else at the same moment. Check it and try again.');
  reportError(refused);
}

// ------------------------------------------------------------------ the interface callers use

export function readBus(): AfBooking[] {
  if (apiSignedIn()) {
    startRemote();
    return remote.bookings;
  }
  return readLocal();
}

export function busBooking(id: string): AfBooking | undefined {
  return readBus().find((b) => b.id === id);
}

/** Read-modify-write on the freshest copy, appending an audit event. */
export function updateBusBooking(
  id: string,
  mutate: (booking: AfBooking) => void,
  event: Omit<AfEvent, 'at'>
): AfBooking | undefined {
  if (apiSignedIn()) {
    const base = busBooking(id);
    if (!base) return undefined;
    // Show the change at once; the server's answer replaces it a moment later.
    const optimistic = clone(base);
    mutate(optimistic);
    const at = new Date().toISOString();
    optimistic.events = [...(optimistic.events ?? []), { ...event, at }];
    optimistic.updatedAt = at;
    putRemote(optimistic);
    const sent = pushUpdate(id, mutate, event, base).finally(() => outgoing.delete(sent));
    outgoing.add(sent);
    return optimistic;
  }
  const bookings = readLocal();
  const booking = bookings.find((b) => b.id === id);
  if (!booking) return undefined;
  mutate(booking);
  const at = new Date().toISOString();
  booking.events = [...(booking.events ?? []), { ...event, at }];
  booking.updatedAt = at;
  booking.revision = (booking.revision ?? 1) + 1;
  writeLocal(bookings);
  return booking;
}

/**
 * Sends one change and waits for the server's answer. Nothing optimistic is shown: on refusal the
 * server's message is thrown, so the caller can tell the user and keep its own state unchanged.
 */
export async function updateBusBookingNow(
  id: string,
  mutate: (booking: AfBooking) => void,
  event: Omit<AfEvent, 'at'>
): Promise<AfBooking> {
  if (!apiSignedIn()) {
    const local = updateBusBooking(id, mutate, event);
    if (!local) throw new Error('NOT_FOUND: Booking not found');
    return local;
  }
  let current = busBooking(id) ?? (await fetchOne(id));
  for (let attempt = 0; current && attempt < 3; attempt++) {
    const copy = clone(current);
    mutate(copy);
    try {
      const saved = await authed<AfBooking>('PATCH', `/api/v1/bookings/${encodeURIComponent(id)}`, {
        booking: bookingPatch(current, copy),
        baseRevision: current.revision ?? 1,
        event: { type: event.type, ...(event.note ? { note: event.note } : {}) },
      });
      putRemote(saved);
      return saved;
    } catch (error) {
      if (!(error instanceof AfApiError) || error.code !== 'REVISION_CONFLICT') throw error;
      current = await fetchOne(id);
    }
  }
  throw new Error('NOT_FOUND: The booking could not be loaded from the server');
}

/** Operations: ask the server to look the addresses up again and work out the distance. */
export async function refreshBusRoute(id: string): Promise<AfBooking> {
  const saved = await authed<AfBooking>('POST', `/api/v1/bookings/${encodeURIComponent(id)}/route`);
  putRemote(saved);
  return saved;
}

/** Creates a booking on the server and waits for it (server id, reference and revision). */
export async function createBusBooking(booking: Omit<AfBooking, 'id' | 'reference' | 'revision' | 'events' | 'createdAt' | 'updatedAt'> & { events?: AfBooking['events'] }, event?: { type: string; note?: string }): Promise<AfBooking> {
  const saved = await authed<AfBooking>('POST', '/api/v1/bookings', { booking, event });
  putRemote(saved);
  return saved;
}

export function upsertBusBooking(booking: AfBooking) {
  if (apiSignedIn()) {
    putRemote(booking);
    void authed<AfBooking>('POST', '/api/v1/bookings', { booking })
      .then((saved) => putRemote(saved, booking.id))
      .catch((error) => {
        remote.bookings = remote.bookings.filter((b) => b.id !== booking.id);
        emit();
        reportError(error);
      });
    return;
  }
  const bookings = readLocal().filter((b) => b.id !== booking.id);
  writeLocal([booking, ...bookings]);
}

/** Notifies when the bookings change: another tab or the mobile web app (demo), or the server (API). */
export function subscribeBus(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  if (apiSignedIn()) startRemote();
  remote.listeners.add(onChange);
  const handler = (e: StorageEvent) => {
    if (e.key === AF_BUS_KEY) onChange();
  };
  window.addEventListener('storage', handler);
  return () => {
    remote.listeners.delete(onChange);
    window.removeEventListener('storage', handler);
  };
}

/**
 * The closed business reminder in main (docs/designs/idle-business-reminder.md).
 *
 *   open business:   needsYou:report, board and schedule changes, each check
 *                      └─▶ saveOpen ──▶ userData/offices/<open id>/closed-waits.json
 *                    switch away ──▶ closeNow (last save; later reports ignored)
 *   closed ones:     check (launch, every 15 min, waking, any settings save)
 *                      └─▶ read their closed-waits.json ──▶ whatWaits, reminderPlan
 *                          ──▶ one notice (or one for several) ──▶ Open it
 *
 * It reads only files the app itself wrote for each business, never a closed
 * business's own folder, and it never tells an agent, the hive or a prompt
 * anything about another business: the hive, the settings and the switch are
 * handed in by index.ts, for the open business only. No electron import, so
 * tests run it with plain node.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BusinessRow } from './officeSettings';
import type { OfficeEntry } from './officeKeys';
import type { WaitingClock } from '../shared/cardGuards';
import type { ScheduledMission } from '../shared/missions';
import { ownerLedger } from '../shared/taskLedger';
import {
  catchUpTimes, followUpTimes, groupedBody, groupedTitle, isDue, parseClosedWaits, parseSnooze, reminderBody, reminderPlan,
  whatWaits, type ClosedWaits, type ReminderEntry, type ReminderSnooze, type Waits
} from '../shared/closedBusiness';

/** The file in each business's own app data folder (userData/offices/<id>/). */
export const CLOSED_WAITS_FILE = 'closed-waits.json';
/** Saves of the open business land at most this often. */
const SAVE_EVERY_MS = 5_000;
/** The check over closed businesses runs this often (and on launch and waking). */
export const CHECK_EVERY_MS = 15 * 60_000;
/** A settings save starts a check this long after, so a burst checks once. */
const CHECK_SETTLE_MS = 2_000;

/** The settings and files the reminder reads and writes, handed in by index.ts. */
export interface ReminderStore {
  /** The open business's id, or null. */
  openId: () => string | null;
  /** Every business, as the business menu lists them. */
  list: () => { perOffice: boolean; businesses: BusinessRow[] };
  /** Each business's entry in the settings. */
  offices: () => Record<string, OfficeEntry>;
  /** Save changed entries (merged over the current ones by the caller). */
  saveOffices: (offices: Record<string, OfficeEntry>) => void;
  /** Where a business's saved waits live, or null for a bad id. */
  waitsPath: (id: string) => string | null;
}

export interface ReminderDeps {
  store: ReminderStore;
  /** The open office's board (strictly read: null when it does not parse) and
   *  the hive's Waiting clocks. */
  followUps: () => { tasks: unknown[]; clocks: Record<string, WaitingClock> | undefined } | null;
  /** The open business's schedules, or null when they cannot be read. */
  missions: () => ScheduledMission[] | null;
  /** The built in standup's id (upkeep, never a job to catch up). */
  standupId: string;
  /** Show a notice; null when notifications are off or unsupported. */
  notify: (title: string, body: string, onOpen: () => void) => void;
  /** Open this business as its row in the menu would (closing time first). */
  openBusiness: (home: string) => void;
  /** Bring the window forward with the business menu open. */
  openMenu: () => void;
  /** Tell the windows a business row changed. */
  rowsChanged: () => void;
}

/** A business row with what the reminder adds. */
export type ReminderRow = BusinessRow & { due?: boolean; waits?: Waits | null; snooze?: number | 'off' };

export function readWaitsAt(file: string | null): ClosedWaits | null {
  if (!file || !existsSync(file)) return null;
  try { return parseClosedWaits(JSON.parse(readFileSync(file, 'utf8'))); } catch { return null; }
}

export function writeWaitsAt(file: string | null, w: ClosedWaits): boolean {
  if (!file) return false;
  try {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(w), 'utf8');
    renameSync(tmp, file);
    return true;
  } catch (e) {
    console.error('[closed reminder] could not save what waits:', e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** A report from the window, or null when it is not one. */
export function parseReport(raw: unknown): { needsYou: number; returns: number[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { needsYou?: unknown; returns?: unknown };
  if (typeof r.needsYou !== 'number' || !Number.isInteger(r.needsYou) || r.needsYou < 0 || r.needsYou > 100_000) return null;
  const returns = Array.isArray(r.returns) && r.returns.length <= 500 && r.returns.every((t) => typeof t === 'number' && Number.isFinite(t)) ? r.returns as number[] : [];
  return { needsYou: r.needsYou, returns };
}

export function createClosedBusinessReminder(deps: ReminderDeps) {
  const { store } = deps;
  const readWaits = (id: string): ClosedWaits | null => readWaitsAt(store.waitsPath(id));
  const writeWaits = (id: string, w: ClosedWaits): boolean => writeWaitsAt(store.waitsPath(id), w);
  /** The office this process opened; its saves stop once it is noted closed (E4). */
  let closed = false;
  /** The window's last number, with the times its hidden items return as of
   *  that report: one that passes later, before a save, is still owed. */
  let lastReport: { needsYou: number; returns: number[] } | null = null;
  let lastSaveAt = 0;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let checkTimer: ReturnType<typeof setInterval> | null = null;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  let shown = '';

  /** Save what waits in the open business now, with fresh due times. An
   *  unreadable board or schedule list keeps what was saved before (EOV5). */
  function saveOpen(now = Date.now()): void {
    if (closed) return;
    const id = store.openId();
    if (!id) return;
    const prev = readWaits(id);
    const needs = lastReport ?? (prev ? { needsYou: prev.needsYou, returns: prev.needsYouReturns } : null);
    // Nothing heard from Needs you on this launch and nothing saved before: no
    // number to save yet (the window reports within seconds).
    if (!needs) return;
    let board: ReturnType<ReminderDeps['followUps']> = null;
    try { board = deps.followUps(); } catch { board = null; }
    let missions: ScheduledMission[] | null = null;
    try { missions = deps.missions(); } catch { missions = null; }
    const followUpDue = board
      ? followUpTimes(((ownerLedger({ tasks: board.tasks }) as { tasks?: unknown[] }).tasks) ?? [], board.clocks, now)
      : prev?.followUpDue;
    const catchUpDue = missions ? catchUpTimes(missions, now, deps.standupId) : prev?.catchUpDue;
    if (!followUpDue || !catchUpDue) return;
    lastSaveAt = now;
    writeWaits(id, { v: 1, savedAt: now, needsYou: needs.needsYou, needsYouReturns: needs.returns, followUpDue, catchUpDue });
  }

  /** Save soon: at most every 5 s, the last change always landing. */
  function saveSoon(): void {
    if (closed || saveTimer) return;
    const wait = Math.max(0, lastSaveAt + SAVE_EVERY_MS - Date.now());
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try { saveOpen(); } catch (e) { console.error('[closed reminder] save:', e); }
    }, wait);
  }

  /** Needs you in the open window changed (needsYou:report). */
  function report(raw: unknown, now = Date.now()): void {
    if (closed) return;
    const r = parseReport(raw);
    if (!r) return;
    // A time already passed when the window counted is in its number.
    lastReport = { needsYou: r.needsYou, returns: r.returns.filter((t) => t > now) };
    saveSoon();
  }

  /** The open office is closing (a switch away): the last save, then nothing
   *  more from this process lands on any business (E4). */
  function closeNow(): void {
    if (closed) return;
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { saveOpen(); } catch (e) { console.error('[closed reminder] close save:', e); }
    closed = true;
  }

  function entriesFor(rows: BusinessRow[], now: number): Array<ReminderEntry & { home: string }> {
    const offices = store.offices();
    return rows.filter((r) => r.state === 'closed').map((r) => {
      const entry = offices[r.id];
      return {
        id: r.id, home: r.home, name: r.name, closedAt: r.closedAt,
        snooze: parseSnooze(entry?.remindSnoozedUntil),
        lastRemindedAt: typeof entry?.lastRemindedAt === 'number' ? entry.lastRemindedAt : undefined,
        waits: whatWaits(readWaits(r.id), now)
      };
    });
  }

  /** The business rows with what the reminder adds: whether each closed one
   *  is due, what waits in it, and its snooze. */
  function decorate(list: { perOffice: boolean; businesses: BusinessRow[] }, now = Date.now()): { perOffice: boolean; businesses: ReminderRow[] } {
    if (!list.perOffice) return list;
    const byId = new Map(entriesFor(list.businesses, now).map((e) => [e.id, e]));
    return {
      perOffice: true,
      businesses: list.businesses.map((r) => {
        const e = byId.get(r.id);
        if (!e) return r;
        return { ...r, due: isDue(e, now), waits: e.waits, ...(e.snooze !== undefined ? { snooze: e.snooze } : {}) };
      })
    };
  }

  /** The check: save the open business, remind for the closed ones due, and
   *  tell the windows when a row's due state or counts changed. */
  function check(now = Date.now()): void {
    try { saveOpen(now); } catch (e) { console.error('[closed reminder] save:', e); }
    const list = store.list();
    if (!list.perOffice) return;
    const entries = entriesFor(list.businesses, now);
    const send = reminderPlan(entries, now);
    if (send.length) {
      const offices = { ...store.offices() };
      for (const e of send) if (offices[e.id]) offices[e.id] = { ...offices[e.id], lastRemindedAt: now };
      store.saveOffices(offices);
      if (send.length === 1) {
        const e = send[0];
        deps.notify(e.name ?? 'Yeni işletme', reminderBody(e, now), () => deps.openBusiness(e.home));
      } else {
        deps.notify(groupedTitle(send), groupedBody(send), () => deps.openMenu());
      }
    }
    const sig = JSON.stringify(decorate(list, now).businesses.map((r) => [r.id, r.due ?? null, r.waits ?? null, r.snooze ?? null]));
    if (sig !== shown) {
      const first = shown === '';
      shown = sig;
      if (!first) deps.rowsChanged();
    }
  }

  /** Remind me again for one closed business: until a time, 'off', or null to
   *  turn reminders back on. False for an unknown business or a bad value. */
  function snooze(id: unknown, until: unknown): boolean {
    if (typeof id !== 'string') return false;
    const value: ReminderSnooze | null = until === null ? null : parseSnooze(until);
    if (until !== null && value === undefined) return false;
    if (!store.list().perOffice) return false;
    const offices = store.offices();
    const entry = offices[id];
    if (!entry) return false;
    const { remindSnoozedUntil: _old, ...rest } = entry;
    store.saveOffices({ ...offices, [id]: value === null ? rest : { ...rest, remindSnoozedUntil: value } });
    return true;
  }

  /** Check soon after a settings save (a business added, removed, found again
   *  or snoozed, a schedule changed): one check for a burst. */
  function checkSoon(): void {
    if (settleTimer) return;
    settleTimer = setTimeout(() => { settleTimer = null; try { check(); } catch (e) { console.error('[closed reminder] check:', e); } }, CHECK_SETTLE_MS);
  }

  /** Start checking: once shortly after launch, then every 15 minutes. */
  function start(firstAfterMs = 10_000): void {
    if (checkTimer) return;
    setTimeout(() => { try { check(); } catch (e) { console.error('[closed reminder] check:', e); } }, firstAfterMs);
    checkTimer = setInterval(() => { try { check(); } catch (e) { console.error('[closed reminder] check:', e); } }, CHECK_EVERY_MS);
  }

  function stop(): void {
    if (checkTimer) clearInterval(checkTimer);
    if (settleTimer) clearTimeout(settleTimer);
    if (saveTimer) clearTimeout(saveTimer);
    checkTimer = settleTimer = saveTimer = null;
  }

  return { report, saveOpen, saveSoon, closeNow, check, checkSoon, decorate, snooze, start, stop, isClosed: () => closed };
}

export type ClosedBusinessReminder = ReturnType<typeof createClosedBusinessReminder>;

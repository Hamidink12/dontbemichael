/**
 * The business menu's rows as data (docs/designs/separate-businesses.md, DT1,
 * decisions D14, D16 to D18, D21, D22), kept apart from the component so they
 * test without a page.
 */

import { closedFor, snoozeActive, type Waits } from '@shared/closedBusiness';

export interface BusinessRow {
  id: string;
  home: string;
  name: string | null;
  state: 'open' | 'closed' | 'missing' | 'setup';
  closedAt?: number;
  /** Closed 4 hours or more and not snoozed (idle-business-reminder.md). */
  due?: boolean;
  /** What waits in it, from what was saved while it was open; null when unknown. */
  waits?: Waits | null;
  /** Remind me again: until a time, or 'off' until turned back on. */
  snooze?: number | 'off';
}

/** The parts of a due business's row line, as copy keys and counts:
 *  "Closed 6 hours · 1 on Needs you · 2 follow ups · 3 jobs to catch up".
 *  Parts at zero are left out; unknown counts give the time only. Empty for a
 *  business that is not due (its row keeps "Closed since"). */
export function waitParts(row: BusinessRow, now: number = Date.now()): Array<{ key: string; count: number }> {
  if (!row.due || typeof row.closedAt !== 'number') return [];
  const c = closedFor(now - row.closedAt);
  const unit = c.unit === 'minutes' ? 'closedMinutes' : c.unit === 'hours' ? 'closedHours' : 'closedDays';
  const parts = [{ key: `businessMenu.${unit}`, count: c.n }];
  const w = row.waits;
  if (w?.needsYou) parts.push({ key: 'businessMenu.waitsNeedsYou', count: w.needsYou });
  if (w?.followUps) parts.push({ key: 'businessMenu.waitsFollowUps', count: w.followUps });
  if (w?.catchUps) parts.push({ key: 'businessMenu.waitsCatchUps', count: w.catchUps });
  return parts;
}

/** Whether Remind me again is on for this business now. */
export function remindersPaused(row: BusinessRow, now: number = Date.now()): boolean {
  return snoozeActive(row.snooze, now);
}

/** The snooze times Remind me again offers, from `now`. */
export function snoozeUntil(choice: 'day' | 'week' | 'month' | 'off', now: number = Date.now()): number | 'off' {
  const DAY = 86_400_000;
  return choice === 'off' ? 'off' : now + (choice === 'day' ? DAY : choice === 'week' ? 7 * DAY : 30 * DAY);
}

/** What choosing a row does. Open: nothing, it is on screen. Closed: switch to
 *  it (closing time first). Setup not finished: the setup wizard, over the open
 *  business, where it stopped (D18, D19). Folder not found: Settings, to find
 *  it. Only Closed ever starts closing time (D17). */
export type RowAction = 'none' | 'switch' | 'resume' | 'findIt';

export function rowAction(row: BusinessRow): RowAction {
  if (row.state === 'open') return 'none';
  if (row.state === 'missing') return 'findIt';
  if (row.state === 'setup') return 'resume';
  return 'switch';
}

/** Open Add a business: a new one, or a draft to go on with (App.tsx). */
export function openAddBusiness(id?: string): void {
  window.dispatchEvent(new CustomEvent('cth:add-business', { detail: id ? { id } : {} }));
}

/** "9:12" for an office closed today, "Nov 18" for one closed before. */
export function closedTime(at: number, now: number = Date.now(), locale?: string): string {
  const a = new Date(at);
  const n = new Date(now);
  const sameDay = a.getFullYear() === n.getFullYear() && a.getMonth() === n.getMonth() && a.getDate() === n.getDate();
  return sameDay
    ? a.toLocaleTimeString(locale ? [locale] : ['tr-TR'], { hour: 'numeric', minute: '2-digit' })
    : a.toLocaleDateString(locale ? [locale] : ['tr-TR'], { month: 'short', day: 'numeric' });
}

/** The menu lists the businesses only when there are two or more (D14); with
 *  one, it holds only Add a business. The window title names the business in
 *  the same case (D22). */
export function showsBusinesses(rows: BusinessRow[]): boolean {
  return rows.length >= 2;
}

/** The next item for an arrow key, wrapping at the ends (D21). */
export function nextIndex(current: number, count: number, key: 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'): number {
  if (count <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (current < 0) return key === 'ArrowDown' ? 0 : count - 1;
  return key === 'ArrowDown' ? (current + 1) % count : (current - 1 + count) % count;
}

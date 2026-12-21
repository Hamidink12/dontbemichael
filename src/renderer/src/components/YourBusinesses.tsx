import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelButton } from './PixelButton';
import { closedTime, openAddBusiness, remindersPaused, rowAction, snoozeUntil, waitParts, type BusinessRow } from '@/shell/businessMenuRows';

/**
 * Settings, General, Your businesses (docs/designs/separate-businesses.md, DT2,
 * D15 to D18): the same entries as the business menu in the top bar, each with
 * its folder. A closed business opens (closing time first); one whose folder
 * went missing is found again, or removed after a confirm; one whose setup was
 * never finished opens or is removed. Shown once each business keeps its own
 * settings.
 */
export function YourBusinesses({ businesses, onOpen, onChanged }: {
  businesses: BusinessRow[];
  /** Switch to this business (Settings' own open, which handles closing time). */
  onOpen: (home: string) => void;
  /** Something changed here: read the list again. */
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  /** The missing business whose Remove is waiting for the owner's confirm. */
  const [confirming, setConfirming] = useState<string | null>(null);
  // Its folder came back (or it went): the confirm is put away, since Remove
  // for good is only for a business whose folder is gone.
  useEffect(() => {
    if (confirming && !businesses.some((b) => b.id === confirming && b.state === 'missing')) setConfirming(null);
  }, [businesses, confirming]);

  const findIt = async (row: BusinessRow): Promise<void> => {
    setError('');
    const pick = await window.cth.chooseFolder();
    if (!pick.ok) return;
    setBusy(row.id);
    const res = await window.cth.relocateBusiness(row.id, pick.path).catch(() => ({ ok: false, error: 'notFound' as const }));
    setBusy(null);
    if (res.ok) { onChanged(); return; }
    setError(t('settings.business.notThatOffice', { name: row.name ?? t('businessMenu.newBusiness') }));
  };

  const remove = async (row: BusinessRow): Promise<void> => {
    setError('');
    setBusy(row.id);
    const ok = await (row.state === 'missing' ? window.cth.removeMissingBusiness(row.id) : window.cth.removeUnfinishedBusiness(row.id)).catch(() => false);
    setConfirming(null);
    setBusy(null);
    if (ok) onChanged();
    else setError(t('settings.business.couldNotRemove'));
  };

  // Remind me again (idle-business-reminder.md, D5): null turns reminders back on.
  const setSnooze = async (row: BusinessRow, until: number | 'off' | null): Promise<void> => {
    setError('');
    setBusy(row.id);
    const ok = await window.cth.snoozeBusinessReminder(row.id, until).catch(() => false);
    setBusy(null);
    if (ok) onChanged();
    else setError(t('settings.business.couldNotSave'));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }} role="list" aria-label={t('settings.business.title')}>
      {businesses.map((row) => {
        const action = rowAction(row);
        const name = row.name ?? t('businessMenu.newBusiness');
        // What waits is too long to sit beside the name: it gets its own line.
        const waits = row.state === 'closed' ? waitParts(row) : [];
        return (
          <div key={row.id} role="listitem" style={{ display: 'flex', flexDirection: 'column', gap: 8, ...rowStyle }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: row.state === 'open' ? 'var(--cth-green)' : 'var(--cth-ink-4)' }} />
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                  <span title={name} style={{ fontSize: 13.5, fontWeight: 600, color: row.state === 'missing' ? 'var(--cth-ink-3)' : 'var(--cth-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                  <span style={{ fontSize: 11.5, flex: 'none', color: row.state === 'open' ? 'var(--cth-green-text)' : 'var(--cth-ink-3)' }}>
                    {row.state === 'open' ? t('businessMenu.open')
                      : row.state === 'setup' ? t('businessMenu.setupNotFinished')
                        : row.state === 'missing' ? t('businessMenu.folderNotFound')
                          : waits.length ? null
                            : remindersPaused(row) ? (row.snooze === 'off' ? t('settings.business.remindersOff') : t('settings.business.remindersOffUntil', { date: new Date(row.snooze as number).toLocaleDateString('tr-TR', { month: 'short', day: 'numeric' }) }))
                          : row.closedAt ? <>{t('businessMenu.closedSince')} <span style={{ fontFamily: 'var(--cth-font-mono)' }}>{closedTime(row.closedAt)}</span></> : t('businessMenu.closed')}
                  </span>
                </div>
                {waits.length > 0 && (
                  <span style={{ display: 'flex', flexWrap: 'wrap', fontSize: 11.5, lineHeight: '16px', color: 'var(--cth-coral-text)' }}>
                    {waits.map((p, j) => <span key={p.key} style={{ whiteSpace: 'nowrap' }}>{t(p.key, { count: p.count })}{j < waits.length - 1 && '\u00a0·\u00a0'}</span>)}
                  </span>
                )}
                <span title={row.home} style={{ fontFamily: 'var(--cth-font-mono, monospace)', fontSize: 12, color: 'var(--cth-ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.home}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
                {action === 'switch' && (
                  <PixelButton variant="secondary" size="sm" disabled={busy === row.id} onClick={() => onOpen(row.home)}>{t('settings.business.open')}</PixelButton>
                )}
                {row.state === 'closed' && remindersPaused(row) && (
                  <PixelButton variant="ghost" size="sm" disabled={busy === row.id} onClick={() => { void setSnooze(row, null); }}>{t('settings.business.turnBackOn')}</PixelButton>
                )}
                {row.state === 'closed' && !remindersPaused(row) && (
                  <select
                    value=""
                    disabled={busy === row.id}
                    aria-label={t('settings.business.remindAgain')}
                    className="cth-input"
                    style={selectStyle}
                    onChange={(e) => {
                      const v = e.target.value as 'day' | 'week' | 'month' | 'off' | '';
                      if (v) void setSnooze(row, snoozeUntil(v));
                    }}
                  >
                    <option value="" disabled>{t('settings.business.remindAgain')}</option>
                    <option value="day">{t('settings.business.remindDay')}</option>
                    <option value="week">{t('settings.business.remindWeek')}</option>
                    <option value="month">{t('settings.business.remindMonth')}</option>
                    <option value="off">{t('settings.business.remindOff')}</option>
                  </select>
                )}
                {action === 'resume' && (
                  <PixelButton variant="secondary" size="sm" disabled={busy === row.id} onClick={() => openAddBusiness(row.id)}>{t('settings.business.goOn')}</PixelButton>
                )}
                {action === 'findIt' && (
                  <PixelButton variant="secondary" size="sm" disabled={busy === row.id} onClick={() => { void findIt(row); }}>{t('businessMenu.findIt')}</PixelButton>
                )}
                {row.state === 'setup' && (
                  <PixelButton variant="ghost" size="sm" disabled={busy === row.id} onClick={() => { void remove(row); }}>{t('settings.business.remove')}</PixelButton>
                )}
                {row.state === 'missing' && confirming !== row.id && (
                  <PixelButton variant="ghost" size="sm" disabled={busy === row.id} onClick={() => { setError(''); setConfirming(row.id); }}>{t('settings.business.remove')}</PixelButton>
                )}
              </div>
            </div>
            {confirming === row.id && row.state === 'missing' && (
              <div role="group" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingInlineStart: 18 }}>
                <span style={{ flex: 1, fontSize: 12, lineHeight: '18px', color: 'var(--cth-ink-2)' }}>{t('settings.business.removeMissingConfirm', { name })}</span>
                <PixelButton variant="destructive" size="sm" disabled={busy === row.id} onClick={() => { void remove(row); }}>{t('settings.business.removeForGood')}</PixelButton>
                <PixelButton variant="ghost" size="sm" disabled={busy === row.id} onClick={() => setConfirming(null)}>{t('common.cancel')}</PixelButton>
              </div>
            )}
          </div>
        );
      })}
      {error && <div role="alert" style={{ fontSize: 12, lineHeight: '18px', color: 'var(--cth-coral-text)', marginTop: 4 }}>{error}</div>}
    </div>
  );
}

const selectStyle: CSSProperties = { width: 'auto', height: 28, padding: '0 8px', fontSize: 12 };

const rowStyle: CSSProperties = {
  minHeight: 48, padding: '6px 10px', justifyContent: 'center',
  borderRadius: 'var(--cth-r-md)', boxShadow: 'inset 0 0 0 1px var(--cth-line)'
};

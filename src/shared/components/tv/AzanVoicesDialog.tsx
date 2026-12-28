import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, ChevronDown, Play, Square, Volume2, X } from 'lucide-react';
import { I18n } from '../../i18n';
import {
  AZAN_PRAYERS,
  AzanPrayer,
  AzanSettings,
  DUA_IDS,
  DUA_SOURCES,
  DuaId,
  IQAMAH_SOURCE,
  MUEZZIN_SOURCES,
  MuezzinId,
  getAzanPlayCount,
  getDuaForSettings,
  getMuezzinForPrayer,
  isDuaAfterAzanOn,
  isPostPrayerAdhkarOn,
  playAzan,
  playDua,
  playIqamah,
  stopAzan,
  withPrayerMuezzin
} from '../../utils/azanAudio';
import { AzanBridge, AzanWakeStatus, azanWakeStatus } from '../../utils/azanWake';
import {
  PrayerReminderSettings,
  getReminderSettings,
  saveReminderSettings
} from '../../utils/prayerReminders';
import { isBackKey } from '../../hooks/useBackHandler';

const MUEZZIN_IDS = Object.keys(MUEZZIN_SOURCES) as MuezzinId[];
const VOLUME_STEPS = [0.5, 0.75, 0.95, 1.0] as const;
const REMINDER_STEPS: PrayerReminderSettings['minutesBefore'][] = [0, 5, 10, 15, 30];

export function nextVolumeStep(current: number): number {
  const idx = VOLUME_STEPS.findIndex((v) => Math.abs(v - current) < 0.05);
  return VOLUME_STEPS[(idx + 1) % VOLUME_STEPS.length];
}

interface AzanVoicesDialogProps {
  i18n: I18n;
  azanSettings: AzanSettings;
  updateAzanSettings: (updated: AzanSettings) => void;
  bridge: AzanBridge | null;
  phone: boolean;
  onClose: () => void;
}

export const AzanVoicesDialog: React.FC<AzanVoicesDialogProps> = ({
  i18n,
  azanSettings,
  updateAzanSettings,
  bridge,
  phone,
  onClose
}) => {
  const { t } = i18n;
  const firstButtonRef = useRef<HTMLButtonElement>(null);
  const openForAzanButtonRef = useRef<HTMLButtonElement>(null);
  const [previewingRow, setPreviewingRow] = useState<string | null>(null);
  // playAzan() count of the running preview; a newer count means the real Azan took over
  const previewPlayRef = useRef(0);

  // The Du'a recitation dropdown
  const [duaMenuOpen, setDuaMenuOpen] = useState(false);
  const duaButtonRef = useRef<HTMLButtonElement>(null);
  const duaChosenOptionRef = useRef<HTMLButtonElement>(null);
  const duaMenuRef = useRef<HTMLDivElement>(null);
  const duaMenuOpenRef = useRef(false);
  duaMenuOpenRef.current = duaMenuOpen;
  const duaMenuClosingRef = useRef(false);

  // Browser prayer reminders (phones & desktops; TV app uses Open for the Azan instead)
  const notificationsSupported = !bridge && typeof window !== 'undefined' && 'Notification' in window;
  const [reminders, setReminders] = useState<PrayerReminderSettings>(getReminderSettings);

  // Android TV permissions for "Open for the Azan"
  const [wakeStatus, setWakeStatus] = useState<AzanWakeStatus | null>(() => (bridge ? azanWakeStatus(bridge) : null));
  useEffect(() => {
    if (!bridge) return;
    const update = () =>
      setWakeStatus((old) => {
        const status = azanWakeStatus(bridge);
        return old && old.exact === status.exact && old.overlay === status.overlay ? old : status;
      });
    update();
    const timer = setInterval(update, 2000);
    return () => clearInterval(timer);
  }, [bridge]);

  // Allow goes once both are allowed: move focus to the On/Off button beside it
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) {
      openForAzanButtonRef.current?.focus();
    }
  }, [wakeStatus]);

  useEffect(() => {
    if (!phone) firstButtonRef.current?.focus();
  }, [phone]);

  // Close Du'a dropdown via browser Back
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (duaMenuOpenRef.current && e.state?.tvDialog) {
        const active = document.activeElement;
        const focusInList = !active || active === document.body || !!duaMenuRef.current?.contains(active);
        duaMenuClosingRef.current = false;
        setDuaMenuOpen(false);
        if (focusInList) duaButtonRef.current?.focus();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (duaMenuOpen) duaChosenOptionRef.current?.focus();
  }, [duaMenuOpen]);

  // Stop any voice preview on unmount (only if a real Azan hasn't taken over)
  useEffect(() => {
    return () => {
      if (previewPlayRef.current && getAzanPlayCount() === previewPlayRef.current) stopAzan();
    };
  }, []);

  const stopPreview = () => {
    if (getAzanPlayCount() === previewPlayRef.current) stopAzan();
    setPreviewingRow(null);
  };

  const cycleDefaultMuezzin = () => {
    const next = MUEZZIN_IDS[(MUEZZIN_IDS.indexOf(azanSettings.selectedMuezzin) + 1) % MUEZZIN_IDS.length];
    updateAzanSettings({ ...azanSettings, selectedMuezzin: next });
  };

  const cyclePrayerMuezzin = (prayer: AzanPrayer) => {
    const choices: (MuezzinId | null)[] = [null, ...MUEZZIN_IDS];
    const current = azanSettings.prayerMuezzins?.[prayer] ?? null;
    const next = choices[(choices.indexOf(current) + 1) % choices.length];
    updateAzanSettings(withPrayerMuezzin(azanSettings, prayer, next));
  };

  const openDuaMenu = () => {
    window.history.pushState({ tvDialog: true, tvDuaMenu: true }, '');
    duaMenuClosingRef.current = false;
    setDuaMenuOpen(true);
  };

  const closeDuaMenu = () => {
    if (duaMenuClosingRef.current) return;
    if (window.history.state?.tvDuaMenu) {
      duaMenuClosingRef.current = true;
      window.history.back();
    } else {
      setDuaMenuOpen(false);
      duaButtonRef.current?.focus();
    }
  };

  const chooseDua = (dua: DuaId) => {
    if (previewingRow === 'dua') stopPreview();
    updateAzanSettings({ ...azanSettings, selectedDua: dua });
    closeDuaMenu();
  };

  const togglePreview = (row: string, muezzin: MuezzinId | 'iqamah' | 'dua') => {
    if (previewingRow === row) {
      stopPreview();
      return;
    }
    setPreviewingRow(row);
    const done = () => setPreviewingRow((current) => (current === row ? null : current));
    if (muezzin === 'iqamah') playIqamah(done);
    else if (muezzin === 'dua') playDua(done, getDuaForSettings(azanSettings));
    else playAzan(undefined, done, muezzin);
    previewPlayRef.current = getAzanPlayCount();
  };

  const cycleReminderMinutes = async () => {
    const next = REMINDER_STEPS[(REMINDER_STEPS.indexOf(reminders.minutesBefore) + 1) % REMINDER_STEPS.length];
    if (next > 0 && 'Notification' in window && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return;
      } catch {
        return;
      }
    }
    const updated = { ...reminders, minutesBefore: next };
    setReminders(updated);
    saveReminderSettings(updated);
  };

  const iqamahOn = azanSettings.iqamahSound !== false;
  const duaOn = isDuaAfterAzanOn(azanSettings);
  const adhkarOn = isPostPrayerAdhkarOn(azanSettings);
  const openForAzan = !!azanSettings.openForAzan;
  const volumePercent = Math.round((azanSettings.volume ?? 0.95) * 100);

  const iqamahFor = (prayer: AzanPrayer) => azanSettings.iqamahPrayers?.[prayer] !== false;
  const toggleIqamahFor = (prayer: AzanPrayer) => {
    const iqamahPrayers = { ...azanSettings.iqamahPrayers };
    if (iqamahFor(prayer)) iqamahPrayers[prayer] = false;
    else delete iqamahPrayers[prayer];
    updateAzanSettings({ ...azanSettings, iqamahPrayers });
  };

  const toggleOpenFor = (prayer: AzanPrayer) => {
    const openForPrayers = { ...azanSettings.openForPrayers };
    if (openForPrayers[prayer] !== false) openForPrayers[prayer] = false;
    else delete openForPrayers[prayer];
    updateAzanSettings({ ...azanSettings, openForPrayers });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-12'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1300px] rounded-[24px] p-10'
        }`}
      >
        <div className={`shrink-0 flex items-center justify-between border-b border-white/10 ${phone ? 'pb-3 mb-2' : 'pb-5 mb-3'}`}>
          <div className="min-w-0">
            <h3 className={`font-serif leading-tight font-bold text-white ${phone ? 'text-2xl' : 'text-[48px]'}`}>{t('Azan Voices')}</h3>
            <p className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[22px]'}`}>{t('Press OK on Change to pick a voice for each prayer')}</p>
          </div>
          <button
            onClick={onClose}
            className={`shrink-0 bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer ${phone ? 'p-2.5 rounded-xl' : 'p-4 rounded-2xl'}`}
            title={t('Close')}
            aria-label={t('Close')}
          >
            <X className={phone ? 'w-5 h-5' : 'w-8 h-8'} />
          </button>
        </div>

        {/* Extra top/bottom padding keeps the first row's text & TV focus ring from clipping */}
        <div className={`flex-1 min-h-0 flex flex-col overflow-y-auto ${phone ? 'gap-2.5 py-2 px-0.5' : 'gap-2.5 py-3 px-2'}`}>
          {[{ key: 'default', label: t('Default (all prayers)') }, ...AZAN_PRAYERS.map((p) => ({ key: p, label: i18n.prayer(p) }))].map((row, index) => {
            const isDefaultRow = row.key === 'default';
            const own = isDefaultRow ? null : azanSettings.prayerMuezzins?.[row.key as AzanPrayer];
            const effective = isDefaultRow ? azanSettings.selectedMuezzin : getMuezzinForPrayer(azanSettings, row.key);
            const isPreviewing = previewingRow === row.key;
            return (
              <div
                key={row.key}
                className={`flex items-center border ${
                  phone ? 'flex-wrap gap-2.5 px-3.5 py-3 rounded-2xl' : 'gap-6 px-7 py-3 rounded-3xl'
                } ${isDefaultRow ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/5 border-white/10'}`}
              >
                <div className={`font-bold text-white ${phone ? 'w-full text-base' : 'w-[300px] shrink-0 text-[28px]'}`}>{row.label}</div>
                <div className="flex-1 min-w-0">
                  <div className={`font-semibold text-amber-200 truncate ${phone ? 'text-sm' : 'text-[26px]'}`}>
                    {t(MUEZZIN_SOURCES[effective].name)}
                  </div>
                  <div className={`text-neutral-400 truncate ${phone ? 'text-xs' : 'text-[20px]'}`}>
                    {isDefaultRow ? t('Used by every prayer set to Default') : own ? t(MUEZZIN_SOURCES[own].location) : t('Default')}
                  </div>
                </div>
                <div className={`flex items-center shrink-0 ${phone ? 'gap-2 flex-wrap' : 'gap-4'}`}>
                  <button
                    ref={index === 0 ? firstButtonRef : undefined}
                    onClick={() => (isDefaultRow ? cycleDefaultMuezzin() : cyclePrayerMuezzin(row.key as AzanPrayer))}
                    className={`bg-white/10 hover:bg-white/20 font-bold text-white cursor-pointer ${
                      phone ? 'px-3.5 py-2 min-h-[40px] rounded-xl text-xs' : 'px-7 py-3 rounded-2xl text-[22px]'
                    }`}
                    title={t('Change {name} voice', { name: row.label })}
                  >
                    {t('Change')}
                  </button>
                  {!isDefaultRow && iqamahOn && (
                    <button
                      onClick={() => toggleIqamahFor(row.key as AzanPrayer)}
                      aria-pressed={iqamahFor(row.key as AzanPrayer)}
                      className={`font-bold text-center whitespace-nowrap cursor-pointer ${
                        phone ? 'px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'min-w-[170px] px-5 py-3 rounded-2xl text-[20px]'
                      } ${
                        iqamahFor(row.key as AzanPrayer) ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30' : 'bg-white/5 text-neutral-500 hover:bg-white/15'
                      }`}
                      title={t('Turn the {prayer} Iqamah on or off', { prayer: row.label })}
                    >
                      {t(iqamahFor(row.key as AzanPrayer) ? 'Iqamah on' : 'Iqamah off')}
                    </button>
                  )}
                  {!isDefaultRow && bridge && openForAzan && (
                    <button
                      onClick={() => toggleOpenFor(row.key as AzanPrayer)}
                      aria-pressed={azanSettings.openForPrayers?.[row.key as AzanPrayer] !== false}
                      className={`font-bold text-center whitespace-nowrap cursor-pointer ${
                        phone ? 'px-3 py-2 min-h-[40px] rounded-xl text-xs' : 'min-w-[170px] px-5 py-3 rounded-2xl text-[20px]'
                      } ${
                        azanSettings.openForPrayers?.[row.key as AzanPrayer] !== false
                          ? 'bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                          : 'bg-white/5 text-neutral-500 hover:bg-white/15'
                      }`}
                      title={t('Open the app for the {prayer} Azan or not', { prayer: row.label })}
                    >
                      {t(azanSettings.openForPrayers?.[row.key as AzanPrayer] !== false ? 'Opens' : "Doesn't open")}
                    </button>
                  )}
                  <button
                    onClick={() => togglePreview(row.key, effective)}
                    className={`cursor-pointer ${phone ? 'p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl' : 'p-4 rounded-2xl'} ${
                      isPreviewing ? 'bg-rose-500 text-white' : 'bg-amber-500 text-neutral-950'
                    }`}
                    title={t(isPreviewing ? 'Stop {name} preview' : 'Listen to {name} voice', { name: row.label })}
                    aria-label={t(isPreviewing ? 'Stop {name} preview' : 'Listen to {name} voice', { name: row.label })}
                  >
                    {isPreviewing ? <Square className={phone ? 'w-4 h-4 fill-current' : 'w-7 h-7 fill-current'} /> : <Play className={phone ? 'w-4 h-4 fill-current' : 'w-7 h-7 fill-current'} />}
                  </button>
                </div>
              </div>
            );
          })}

          {/* Azan Volume */}
          <div className={`flex items-center border bg-white/5 border-white/10 ${phone ? 'flex-wrap gap-2.5 px-3.5 py-3 rounded-2xl' : 'gap-6 px-7 py-3 rounded-3xl'}`}>
            <div className={`font-bold text-white flex items-center gap-2 ${phone ? 'w-full text-base' : 'w-[300px] shrink-0 text-[28px]'}`}>
              <Volume2 className={phone ? 'w-4 h-4 text-amber-300' : 'w-7 h-7 text-amber-300'} />
              <span>{t('Azan Volume')}</span>
            </div>
            <div className={`flex-1 min-w-0 text-neutral-400 ${phone ? 'text-xs' : 'text-[20px]'}`}>
              {t('Volume for Azan, Iqamah and Du\'a recordings')}
            </div>
            <button
              onClick={() => updateAzanSettings({ ...azanSettings, volume: nextVolumeStep(azanSettings.volume ?? 0.95) })}
              className={`bg-white/10 hover:bg-white/20 font-bold text-amber-200 font-mono cursor-pointer ${
                phone ? 'px-4 py-2 min-h-[40px] rounded-xl text-sm' : 'min-w-[130px] px-7 py-3 rounded-2xl text-[22px]'
              }`}
              title={t('Azan Volume')}
            >
              {volumePercent}%
            </button>
          </div>

          {/* The Iqamah, played when the Iqamah countdown ends */}
          <div className={`flex items-center border bg-emerald-500/10 border-emerald-500/30 ${phone ? 'flex-wrap gap-2.5 px-3.5 py-3 rounded-2xl' : 'gap-6 px-7 py-3 rounded-3xl'}`}>
            <div className={`font-bold text-white ${phone ? 'w-full text-base' : 'w-[300px] shrink-0 text-[28px]'}`}>{t('Iqamah')}</div>
            <div className="flex-1 min-w-0">
              <div className={`font-semibold text-amber-200 truncate ${phone ? 'text-sm' : 'text-[26px]'}`}>{t(IQAMAH_SOURCE.name)}</div>
              <div className={`text-neutral-400 ${phone ? 'text-xs' : 'text-[20px]'}`}>{t(iqamahOn ? 'Plays when the Iqamah countdown ends' : 'Off')}</div>
            </div>
            <div className={`flex items-center shrink-0 ${phone ? 'gap-2' : 'gap-4'}`}>
              <button
                onClick={() => updateAzanSettings({ ...azanSettings, iqamahSound: !iqamahOn })}
                aria-pressed={iqamahOn}
                className={`font-bold cursor-pointer ${phone ? 'px-3.5 py-2 min-h-[40px] rounded-xl text-xs' : 'px-7 py-3 rounded-2xl text-[22px]'} ${
                  iqamahOn ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
                }`}
                title={t('Turn the Iqamah on or off')}
              >
                {t(iqamahOn ? 'On' : 'Off')}
              </button>
              <button
                onClick={() => togglePreview('iqamah', 'iqamah')}
                className={`cursor-pointer ${phone ? 'p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl' : 'p-4 rounded-2xl'} ${
                  previewingRow === 'iqamah' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-neutral-950'
                }`}
                title={t(previewingRow === 'iqamah' ? 'Stop the Iqamah preview' : 'Listen to the Iqamah')}
                aria-label={t(previewingRow === 'iqamah' ? 'Stop the Iqamah preview' : 'Listen to the Iqamah')}
              >
                {previewingRow === 'iqamah' ? <Square className={phone ? 'w-4 h-4 fill-current' : 'w-7 h-7 fill-current'} /> : <Play className={phone ? 'w-4 h-4 fill-current' : 'w-7 h-7 fill-current'} />}
              </button>
            </div>
          </div>

          {/* Android TV app: open over other apps and out of standby for the Azan */}
          {bridge && (
            <div className="flex items-center gap-6 px-7 py-3 rounded-3xl border bg-sky-500/10 border-sky-500/30">
              <div className="w-[300px] shrink-0 text-[28px] font-bold text-white">{t('Open for the Azan')}</div>
              <div className="flex-1 min-w-0">
                <div className="text-[22px] text-neutral-200">
                  {t(
                    !openForAzan
                      ? 'Off: the Azan plays only while the app is on screen'
                      : !azanSettings.autoAzanEnabled
                        ? 'Waiting: the Azan sound is off'
                        : 'Turns the TV on and opens over other apps for the Azan and Iqamah, then goes back'
                  )}
                </div>
                {openForAzan && wakeStatus && !wakeStatus.overlay && (
                  <div className="text-[20px] text-rose-300">{t('Needs "Display over other apps" allowed')}</div>
                )}
                {openForAzan && wakeStatus && wakeStatus.overlay && !wakeStatus.exact && (
                  <div className="text-[20px] text-amber-300">{t('Allow "Alarms & reminders" so it opens on the minute (now up to 10 minutes early)')}</div>
                )}
              </div>
              {openForAzan && wakeStatus && (!wakeStatus.overlay || !wakeStatus.exact) && (
                <button
                  onClick={() => (wakeStatus.overlay ? bridge.openExactAlarmSettings() : bridge.openOverlaySettings())}
                  className="px-7 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-[22px] font-bold text-white whitespace-nowrap cursor-pointer"
                  title={t('Open the TV settings to allow it')}
                >
                  {t('Allow')}
                </button>
              )}
              <button
                ref={openForAzanButtonRef}
                onClick={() => updateAzanSettings({ ...azanSettings, openForAzan: !openForAzan })}
                aria-pressed={openForAzan}
                className={`px-7 py-3 rounded-2xl text-[22px] font-bold cursor-pointer ${
                  openForAzan ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
                }`}
                title={t('Turn opening for the Azan on or off')}
              >
                {t(openForAzan ? 'On' : 'Off')}
              </button>
            </div>
          )}

          {/* Browser Prayer Reminders (phones & desktop browsers) */}
          {notificationsSupported && (
            <div className={`flex items-center border bg-sky-500/10 border-sky-500/30 ${phone ? 'flex-wrap gap-2.5 px-3.5 py-3 rounded-2xl' : 'gap-6 px-7 py-3 rounded-3xl'}`}>
              <div className={`font-bold text-white flex items-center gap-2 ${phone ? 'w-full text-base' : 'w-[300px] shrink-0 text-[28px]'}`}>
                <Bell className={phone ? 'w-4 h-4 text-sky-300' : 'w-7 h-7 text-sky-300'} />
                <span>{t('Prayer Reminders')}</span>
              </div>
              <div className={`flex-1 min-w-0 text-neutral-300 ${phone ? 'text-xs' : 'text-[20px]'}`}>
                {t('Notify me before the Adhan')}
              </div>
              <button
                onClick={cycleReminderMinutes}
                className={`font-bold whitespace-nowrap cursor-pointer ${phone ? 'px-3.5 py-2 min-h-[40px] rounded-xl text-xs' : 'px-7 py-3 rounded-2xl text-[22px]'} ${
                  reminders.minutesBefore > 0 ? 'bg-sky-500/25 text-sky-200 hover:bg-sky-500/35' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
                }`}
                title={t('Notify me before the Adhan')}
              >
                {reminders.minutesBefore > 0 ? t('{n} min', { n: reminders.minutesBefore }) : t('Off')}
              </button>
            </div>
          )}

          {/* The Du'a after the Azan */}
          {DUA_IDS.length > 1 && (
            <div className={`flex items-center border bg-white/5 border-white/10 ${phone ? 'flex-wrap gap-2.5 px-3.5 py-3 rounded-2xl' : 'gap-6 px-7 py-3 rounded-3xl'}`}>
              <div className={`font-bold text-white ${phone ? 'w-full text-base' : 'w-[300px] shrink-0 text-[28px]'}`}>{t("Du'a after Azan")}</div>
              <div className={`relative min-w-0 ${phone ? 'w-full' : 'flex-1'}`}>
                <button
                  ref={duaButtonRef}
                  onClick={() => (duaMenuOpen ? closeDuaMenu() : openDuaMenu())}
                  aria-haspopup="listbox"
                  aria-expanded={duaMenuOpen}
                  className={`w-full flex items-center bg-white/10 hover:bg-white/20 text-start cursor-pointer ${phone ? 'gap-2 px-3 py-2 rounded-xl' : 'gap-4 px-6 py-2 rounded-2xl'}`}
                  title={t("Change the Du'a recitation")}
                >
                  <div className="flex-1 min-w-0">
                    <div className={`font-semibold text-amber-200 truncate ${phone ? 'text-sm' : 'text-[26px]'}`}>{t(DUA_SOURCES[getDuaForSettings(azanSettings)].name)}</div>
                    <div className={`text-neutral-400 truncate ${phone ? 'text-xs' : 'text-[20px]'}`}>{t(DUA_SOURCES[getDuaForSettings(azanSettings)].location)}</div>
                  </div>
                  <ChevronDown className={`shrink-0 text-neutral-300 transition-transform ${phone ? 'w-5 h-5' : 'w-8 h-8'} ${duaMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {duaMenuOpen && (
                  <div
                    ref={duaMenuRef}
                    role="dialog"
                    aria-label={t("Du'a after Azan")}
                    onKeyDown={(e) => {
                      if (isBackKey(e)) {
                        e.preventDefault();
                        e.nativeEvent.stopPropagation();
                        closeDuaMenu();
                      }
                    }}
                    onBlur={(e) => {
                      const to = e.relatedTarget as Node | null;
                      if (duaMenuOpenRef.current && !e.currentTarget.contains(to) && to !== duaButtonRef.current) closeDuaMenu();
                    }}
                    className="absolute bottom-full inset-x-0 mb-2 z-10 flex flex-col gap-1 p-2 rounded-2xl bg-[var(--tv-dialog)] border border-amber-500/40 shadow-2xl"
                  >
                    <div role="listbox" className="flex flex-col gap-1">
                      {DUA_IDS.map((id) => {
                        const chosen = id === getDuaForSettings(azanSettings);
                        return (
                          <button
                            key={id}
                            ref={chosen ? duaChosenOptionRef : undefined}
                            role="option"
                            aria-selected={chosen}
                            onClick={() => chooseDua(id)}
                            className={`flex items-center text-start cursor-pointer ${phone ? 'gap-2 px-3 py-2 rounded-lg' : 'gap-4 px-5 py-2.5 rounded-xl'} ${
                              chosen ? 'bg-amber-500/20' : 'hover:bg-white/10 focus:bg-white/10'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <div className={`font-semibold text-white truncate ${phone ? 'text-sm' : 'text-[24px]'}`}>{t(DUA_SOURCES[id].name)}</div>
                              <div className={`text-neutral-400 truncate ${phone ? 'text-xs' : 'text-[18px]'}`}>{t(DUA_SOURCES[id].location)}</div>
                            </div>
                            {chosen && <Check className={`shrink-0 text-amber-300 ${phone ? 'w-4 h-4' : 'w-7 h-7'}`} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className={`flex items-center shrink-0 ${phone ? 'gap-2 ms-auto' : 'gap-4'}`}>
                <button
                  onClick={() => updateAzanSettings({ ...azanSettings, duaAfterAzan: !duaOn })}
                  aria-pressed={duaOn}
                  className={`font-bold cursor-pointer ${phone ? 'px-3.5 py-2 min-h-[40px] rounded-xl text-xs' : 'px-7 py-3 rounded-2xl text-[22px]'} ${
                    duaOn ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
                  }`}
                  title={t("Turn the Du'a after the Azan on or off")}
                >
                  {t(duaOn ? 'On' : 'Off')}
                </button>
                <button
                  onClick={() => togglePreview('dua', 'dua')}
                  className={`cursor-pointer ${phone ? 'p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl' : 'p-4 rounded-2xl'} ${
                    previewingRow === 'dua' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-neutral-950'
                  }`}
                  title={t(previewingRow === 'dua' ? "Stop the Du'a preview" : "Listen to the Du'a")}
                  aria-label={t(previewingRow === 'dua' ? "Stop the Du'a preview" : "Listen to the Du'a")}
                >
                  {previewingRow === 'dua' ? <Square className={phone ? 'w-4 h-4 fill-current' : 'w-7 h-7 fill-current'} /> : <Play className={phone ? 'w-4 h-4 fill-current' : 'w-7 h-7 fill-current'} />}
                </button>
              </div>
            </div>
          )}

          {/* Post-Prayer Adhkar screen */}
          <div className={`flex items-center border bg-white/5 border-white/10 ${phone ? 'flex-wrap gap-2.5 px-3.5 py-3 rounded-2xl' : 'gap-6 px-7 py-3 rounded-3xl'}`}>
            <div className={`font-bold text-white ${phone ? 'w-full text-base' : 'w-[300px] shrink-0 text-[28px]'}`}>{t('Adhkar after Prayer')}</div>
            <div className={`flex-1 min-w-0 text-neutral-400 ${phone ? 'text-xs' : 'text-[20px]'}`}>
              {t('Shows Sunnah remembrances for 4 minutes after prayer ends')}
            </div>
            <button
              onClick={() => updateAzanSettings({ ...azanSettings, postPrayerAdhkar: !adhkarOn })}
              aria-pressed={adhkarOn}
              className={`font-bold cursor-pointer ${phone ? 'px-3.5 py-2 min-h-[40px] rounded-xl text-xs' : 'px-7 py-3 rounded-2xl text-[22px]'} ${
                adhkarOn ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
              }`}
              title={t('Turn Post-Prayer Adhkar on or off')}
            >
              {t(adhkarOn ? 'On' : 'Off')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

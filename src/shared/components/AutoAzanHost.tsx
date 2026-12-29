import React, { useState, useEffect } from 'react';
import { getDuePrayer } from '../utils/prayerTimes';
import {
  MuezzinId,
  playAzan,
  stopAdhan,
  getAzanSettings,
  getMuezzinForPrayer,
  claimAzanTrigger,
  isIqamahPlaying,
  isDuaAfterAzanOn,
  precacheSelectedAzanAudio,
  unlockAudioOnFirstInteraction
} from '../utils/azanAudio';
import { showNotification } from '../utils/notify';
import { currentI18n } from '../i18n';
import { checkPrayerReminders } from '../utils/prayerReminders';
import { useMosquePrayerClock } from '../hooks/useMosquePrayerClock';
import { AzanLiveModal } from './AzanLiveModal';

/** The popup closes after this long even if the Azan never reports its end (e.g. sound blocked) */
const AZAN_POPUP_MAX_MS = 8 * 60_000;

/**
 * The app-wide auto-Azan watcher. Render exactly one per app: it plays the Azan
 * when a prayer time arrives at the selected mosque and shows the live Azan modal.
 */
export const AutoAzanHost: React.FC<{ tv?: boolean; onOpenChange?: (open: boolean) => void }> = ({ tv = false, onOpenChange }) => {
  const { mosque: selectedMosque, prayerData, now } = useMosquePrayerClock();
  const [activePrayer, setActivePrayer] = useState<{ name: string; time: string; muezzin: MuezzinId } | null>(null);
  // The browser refused to start the Azan because the page hasn't been tapped since it loaded
  const [soundBlocked, setSoundBlocked] = useState(false);
  // The Azan has played to the end: the popup moves on to the Du'a
  const [azanEnded, setAzanEnded] = useState(false);

  const open = activePrayer !== null;
  useEffect(() => onOpenChange?.(open), [open]);

  const closePopup = () => {
    setActivePrayer(null);
    setSoundBlocked(false);
    setAzanEnded(false);
  };

  // With the Du'a turned off, the popup closes when the Azan ends
  const onAzanEnded = () => {
    if (isDuaAfterAzanOn(getAzanSettings())) setAzanEnded(true);
    else closePopup();
  };

  const startAzan = (muezzin: MuezzinId) => {
    setSoundBlocked(false);
    setAzanEnded(false);
    playAzan(undefined, onAzanEnded, muezzin, () => setSoundBlocked(true));
  };

  // Any tap or key press unlocks sound so the automatic Azan is allowed to play later;
  // also warm the offline cache with the user's selected Azan, Iqamah and Du'a MP3s.
  useEffect(() => {
    unlockAudioOnFirstInteraction();
    precacheSelectedAzanAudio();
  }, []);

  // Reuses the shared 1-second prayer snapshot instead of polling calculateMosquePrayerTimes separately
  useEffect(() => {
    checkPrayerReminders(prayerData, selectedMosque);
    const azanSettings = getAzanSettings();
    const duePrayer = azanSettings.autoAzanEnabled ? getDuePrayer(prayerData) : null;
    if (!duePrayer || !claimAzanTrigger(`${prayerData.localDateKey}_${duePrayer.name}`)) return;

    const muezzin = getMuezzinForPrayer(azanSettings, duePrayer.name);
    setActivePrayer({ ...duePrayer, muezzin });
    startAzan(muezzin);

    const i18n = currentI18n();
    showNotification(i18n.t('Allahu Akbar • Time for {prayer} prayer', { prayer: i18n.prayer(duePrayer.name) }), {
      body: i18n.t('Prayer time has arrived at {mosque} ({suburb}).', { mosque: selectedMosque.name, suburb: selectedMosque.suburb }),
      icon: './icon-512.png'
    });
  }, [now, prayerData, selectedMosque]);

  // Azan → Du'a → the Iqamah countdown underneath; after the prayer the screen and the
  // Quran carry on from where they were. The popup also gives way when the Iqamah starts.
  useEffect(() => {
    if (!activePrayer) return;
    const watch = setInterval(() => {
      if (isIqamahPlaying()) closePopup();
    }, 1000);
    const timer = setTimeout(closePopup, AZAN_POPUP_MAX_MS);
    return () => {
      clearInterval(watch);
      clearTimeout(timer);
    };
  }, [activePrayer]);

  return (
    <AzanLiveModal
      isOpen={open}
      prayerName={activePrayer?.name ?? ''}
      prayerTime={activePrayer?.time ?? ''}
      mosque={selectedMosque}
      prayerData={prayerData}
      soundBlocked={soundBlocked}
      azanEnded={azanEnded}
      tv={tv}
      onTapToPlay={() => {
        // Runs inside the tap, so the browser now allows the chosen voice to play
        if (!activePrayer) return;
        startAzan(activePrayer.muezzin);
      }}
      onClose={() => {
        closePopup();
        stopAdhan();
      }}
    />
  );
};

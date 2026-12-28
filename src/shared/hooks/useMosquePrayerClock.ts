import { useSyncExternalStore } from 'react';
import {
  Mosque,
  PrayerTimesResult,
  calculateMosquePrayerTimes,
  getSelectedMosque,
  MOSQUE_CHANGE_EVENT,
  CALC_SETTINGS_EVENT
} from '../utils/prayerTimes';
import { getHijriDate, HIJRI_ADJUST_EVENT } from '../utils/hijri';

export interface MosquePrayerClockSnapshot {
  now: Date;
  mosque: Mosque;
  prayerData: PrayerTimesResult;
  timeStr: string;
  period: 'AM' | 'PM';
  secondsStr: string;
  hijriStr: string;
  mosqueDay: Date;
}

function buildSnapshot(date: Date = new Date()): MosquePrayerClockSnapshot {
  const mosque = getSelectedMosque();
  const prayerData = calculateMosquePrayerTimes(mosque, date);
  const [h, m] = prayerData.localTime24.split(':').map(Number);
  const timeStr = `${h % 12 || 12}:${String(m).padStart(2, '0')}`;
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  const secondsStr = String(date.getSeconds()).padStart(2, '0');
  const mosqueDay = new Date(`${prayerData.localDateKey}T12:00:00`);
  const hijriStr = getHijriDate(mosqueDay).formatted;
  return { now: date, mosque, prayerData, timeStr, period, secondsStr, hijriStr, mosqueDay };
}

let currentSnapshot: MosquePrayerClockSnapshot = buildSnapshot();
const listeners = new Set<() => void>();
let intervalId: ReturnType<typeof setInterval> | null = null;

function emit(): void {
  currentSnapshot = buildSnapshot();
  listeners.forEach((listener) => listener());
}

function start(): void {
  if (intervalId !== null) return;
  emit();
  intervalId = setInterval(emit, 1000);
  if (typeof window !== 'undefined') {
    window.addEventListener(MOSQUE_CHANGE_EVENT, emit);
    window.addEventListener(CALC_SETTINGS_EVENT, emit);
    window.addEventListener(HIJRI_ADJUST_EVENT, emit);
    window.addEventListener('storage', emit);
  }
}

function stop(): void {
  if (intervalId === null) return;
  clearInterval(intervalId);
  intervalId = null;
  if (typeof window !== 'undefined') {
    window.removeEventListener(MOSQUE_CHANGE_EVENT, emit);
    window.removeEventListener(CALC_SETTINGS_EVENT, emit);
    window.removeEventListener(HIJRI_ADJUST_EVENT, emit);
    window.removeEventListener('storage', emit);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

function getSnapshot(): MosquePrayerClockSnapshot {
  return currentSnapshot;
}

/**
 * Shared 1-second prayer clock for the selected mosque. One interval serves the
 * TV display, AutoAzanHost, and theme watcher so prayer times are calculated once
 * per second instead of in multiple independent timers.
 */
export function useMosquePrayerClock(): MosquePrayerClockSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

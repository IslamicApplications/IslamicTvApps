import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, CalendarDays, Globe, LocateFixed, Plus, Search, Star } from 'lucide-react';
import { I18n } from '../../i18n';
import {
  CALC_METHODS,
  CALC_METHOD_IDS,
  CalcMethodId,
  CalcSettings,
  Mosque,
  WORLD_REGIONS,
  WorldRegion,
  formatLocationLocalTime,
  getAllMosques,
  getCalcSettings,
  getMosquesSortedByDistance,
  getPinnedLocationIds,
  getRecentLocationIds,
  mosqueDisplayName,
  mosqueLocationLabel,
  saveCalcSettings,
  saveCustomMosque,
  togglePinnedLocation
} from '../../utils/prayerTimes';
import { IN_ANDROID_APP } from '../../utils/androidApp';
import { HijriAdjust } from '../HijriAdjust';
import { ScrollArrows } from '../ScrollArrows';

const MINUTE_OFFSETS = [0, 1, 2, 3, 5, -5, -3, -2, -1] as const;

/** Matches mosques and world cities by English or Arabic name, suburb, country, region, area, or state. */
export function filterMosques(mosques: Mosque[], query: string): Mosque[] {
  const q = query.trim().toLowerCase();
  if (!q) return mosques;
  return mosques.filter(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      (m.nameAr?.toLowerCase().includes(q) ?? false) ||
      m.suburb.toLowerCase().includes(q) ||
      m.area.toLowerCase().includes(q) ||
      m.state.toLowerCase().includes(q) ||
      (m.country?.toLowerCase().includes(q) ?? false) ||
      (m.countryAr?.toLowerCase().includes(q) ?? false) ||
      (m.region?.toLowerCase().includes(q) ?? false)
  );
}
import { MenuHeader } from './MenuHeader';
import { QUIET, choice, toggle } from './menuStyles';

interface MosquePickerDialogProps {
  i18n: I18n;
  selectedMosque: Mosque;
  phone: boolean;
  onSelect: (mosque: Mosque) => void;
  onOpenTimetable?: () => void;
  onClose: () => void;
}

export const MosquePickerDialog: React.FC<MosquePickerDialogProps> = ({
  i18n,
  selectedMosque,
  phone,
  onSelect,
  onOpenTimetable,
  onClose
}) => {
  const { t } = i18n;
  const selectedButtonRef = useRef<HTMLButtonElement>(null);
  const pickerTabButtonRef = useRef<HTMLButtonElement>(null);
  const pickerListRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<'mosques' | 'world'>(() => (selectedMosque.isWorldCity ? 'world' : 'mosques'));
  const [pickerState, setPickerState] = useState<string | null>(null);
  const [pickerRegion, setPickerRegion] = useState<WorldRegion | null>(null);
  const [pickerCountry, setPickerCountry] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [nearbyLocations, setNearbyLocations] = useState<Mosque[] | null>(null);
  const [calcSettings, setCalcSettings] = useState<CalcSettings>(getCalcSettings);
  const [pinnedIds, setPinnedIds] = useState<string[]>(getPinnedLocationIds);
  const [recentIds] = useState<string[]>(getRecentLocationIds);
  const [clockTick, setClockTick] = useState(() => new Date());

  // Refresh live local times shown on world city rows every 30 seconds while picker is open
  useEffect(() => {
    const id = setInterval(() => setClockTick(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Add Custom City / Mosque inline form (browsers & phones)
  const [addingCustom, setAddingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCountry, setCustomCountry] = useState('');
  const [customLat, setCustomLat] = useState('');
  const [customLng, setCustomLng] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const allLocations = useMemo(() => getAllMosques(), []);
  const australianMosques = useMemo(
    () =>
      allLocations
        .filter((m) => !m.isWorldCity)
        .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name)),
    [allLocations]
  );
  const worldCities = useMemo(
    () =>
      allLocations
        .filter((m) => m.isWorldCity)
        .sort((a, b) => mosqueDisplayName(a, i18n.isArabic).localeCompare(mosqueDisplayName(b, i18n.isArabic))),
    [allLocations, i18n.isArabic]
  );

  const pickerStates = useMemo(() => [...new Set(australianMosques.map((m) => m.state))], [australianMosques]);
  const stateCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of australianMosques) counts[m.state] = (counts[m.state] ?? 0) + 1;
    return counts;
  }, [australianMosques]);
  const regionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of worldCities) {
      if (m.region) counts[m.region] = (counts[m.region] ?? 0) + 1;
    }
    return counts;
  }, [worldCities]);

  const shownPickerState = pickerState ?? (selectedMosque.isWorldCity ? pickerStates[0] ?? 'VIC' : selectedMosque.state);
  const shownPickerRegion: WorldRegion = pickerRegion ?? selectedMosque.region ?? 'Middle East';
  const isSearching = search.trim().length > 0;

  const regionCities = useMemo(
    () => worldCities.filter((c) => c.region === shownPickerRegion),
    [worldCities, shownPickerRegion]
  );

  const regionCountries = useMemo(() => {
    const map = new Map<string, { country: string; countryAr?: string; count: number }>();
    for (const c of regionCities) {
      if (!c.country) continue;
      const existing = map.get(c.country);
      if (existing) existing.count++;
      else map.set(c.country, { country: c.country, countryAr: c.countryAr, count: 1 });
    }
    return [...map.values()].sort((a, b) =>
      (i18n.isArabic ? a.countryAr || a.country : a.country).localeCompare(
        i18n.isArabic ? b.countryAr || b.country : b.country
      )
    );
  }, [regionCities, i18n.isArabic]);

  const activeCountry = pickerCountry && regionCountries.some((c) => c.country === pickerCountry) ? pickerCountry : null;

  const quickLocations = useMemo(() => {
    const byId = new Map(allLocations.map((m) => [m.id, m]));
    const orderedIds = [...pinnedIds, ...recentIds.filter((id) => !pinnedIds.includes(id))];
    return orderedIds
      .map((id) => byId.get(id))
      .filter((m): m is Mosque => Boolean(m))
      .slice(0, 8);
  }, [allLocations, pinnedIds, recentIds]);

  const handleTogglePin = (id: string) => {
    setPinnedIds(togglePinnedLocation(id));
  };

  const pickerItems = useMemo(() => {
    if (nearbyLocations) return filterMosques(nearbyLocations, search);
    if (isSearching) return filterMosques(allLocations, search);
    if (mode === 'world') {
      return activeCountry ? regionCities.filter((c) => c.country === activeCountry) : regionCities;
    }
    return australianMosques.filter((m) => m.state === shownPickerState);
  }, [allLocations, australianMosques, regionCities, activeCountry, nearbyLocations, search, isSearching, mode, shownPickerState]);

  useEffect(() => {
    if (!phone && !addingCustom) selectedButtonRef.current?.focus();
  }, [phone, addingCustom]);

  const findNearest = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(t('Geolocation is not supported by your browser'));
      return;
    }
    setLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setNearbyLocations(getMosquesSortedByDistance(pos.coords.latitude, pos.coords.longitude));
      },
      () => {
        setLocating(false);
        setGpsError(t('Could not retrieve GPS location. You can select your mosque manually or add a custom one below.'));
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const detectCustomGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setCustomError(t('Geolocation is not supported by your browser'));
      return;
    }
    setCustomError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomLat(pos.coords.latitude.toFixed(4));
        setCustomLng(pos.coords.longitude.toFixed(4));
      },
      () => setCustomError(t('Could not detect GPS coordinates. Please enter them manually.')),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(customLat);
    const lng = Number(customLng);
    if (!customName.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setCustomError(t('Please give a mosque name, latitude and longitude'));
      return;
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    const created = saveCustomMosque({
      name: customName.trim(),
      loc: customName.trim(),
      suburb: customCountry.trim() || t('Custom location'),
      state: 'CUSTOM',
      country: customCountry.trim() || undefined,
      area: 'CUSTOM',
      address: customCountry.trim() || customName.trim(),
      lat,
      lng,
      timeZone: tz,
      isWorldCity: true,
      link: '',
      iqamaOffsets: { Fajr: 20, Dhuhr: 15, Asr: 15, Maghrib: 5, Isha: 15 },
      jumuah: '1:00 PM'
    });
    onSelect(created);
  };

  const updateCalc = (patch: Partial<CalcSettings>) => {
    const updated = { ...calcSettings, ...patch };
    setCalcSettings(updated);
    saveCalcSettings(updated);
  };

  const cycleCalcMethod = () => {
    const order: ('auto' | CalcMethodId)[] = ['auto', ...CALC_METHOD_IDS];
    const next = order[(order.indexOf(calcSettings.method) + 1) % order.length];
    updateCalc({ method: next });
  };

  const cycleMinuteOffset = () => {
    const idx = MINUTE_OFFSETS.indexOf(calcSettings.minuteOffset as (typeof MINUTE_OFFSETS)[number]);
    const next = MINUTE_OFFSETS[(idx + 1) % MINUTE_OFFSETS.length];
    updateCalc({ minuteOffset: next });
  };

  const calcMethodLabel =
    calcSettings.method === 'auto'
      ? t('Auto (regional)')
      : t(CALC_METHODS[calcSettings.method].label);

  const offsetLabel =
    calcSettings.minuteOffset === 0
      ? '0'
      : calcSettings.minuteOffset > 0
        ? `+${calcSettings.minuteOffset}`
        : `${calcSettings.minuteOffset}`;

  const setting = `shrink-0 border font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
    phone ? 'px-3 py-2 rounded-lg text-xs' : 'px-5 py-3 rounded-xl text-[20px]'
  }`;
  const showSearchTools = !IN_ANDROID_APP && (phone || typeof window !== 'undefined');

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/85 ${
        phone ? 'p-3' : 'px-24 py-10'
      }`}
    >
      <div
        className={`w-full max-h-full flex flex-col bg-[var(--tv-dialog)] border border-white/15 ${
          phone ? 'max-w-lg rounded-2xl p-4' : 'max-w-[1520px] rounded-[24px] p-10'
        }`}
      >
        <MenuHeader
          i18n={i18n}
          phone={phone}
          title={t('Mosques & world cities')}
          actions={
            onOpenTimetable && (
              <button
                onClick={onOpenTimetable}
                className={`inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                  phone ? 'p-2.5 rounded-xl' : 'px-6 py-4 rounded-2xl text-[22px]'
                }`}
                title={t('Monthly timetable')}
                aria-label={t('Monthly timetable')}
              >
                <CalendarDays className={phone ? 'w-5 h-5' : 'w-6 h-6'} />
                {!phone && <span>{t('Monthly timetable')}</span>}
              </button>
            )
          }
          onClose={onClose}
        />

        {/* What the list shows, then (where there is a keyboard or GPS) search, closest and add */}
        <div className={`shrink-0 flex flex-wrap items-center ${phone ? 'gap-2 mb-3' : 'gap-3 mb-4'}`}>
          <div className={`flex bg-white/5 border border-white/10 p-1 ${phone ? 'w-full gap-1 rounded-2xl' : 'gap-1 rounded-2xl'}`}>
            {([['mosques', Building2, 'Australian mosques'], ['world', Globe, 'World cities']] as const).map(([value, Icon, label]) => {
              const shown = mode === value && !nearbyLocations && !addingCustom;
              return (
                <button
                  key={value}
                  onClick={() => {
                    setMode(value);
                    setNearbyLocations(null);
                    setAddingCustom(false);
                  }}
                  aria-pressed={shown}
                  className={`inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 rounded-xl ${
                    phone ? 'flex-1 px-2 py-2 min-h-[40px] text-xs' : 'px-5 py-3 text-[20px]'
                  } ${shown ? 'bg-white/15 text-white' : 'text-neutral-400 hover:bg-white/10'}`}
                >
                  <Icon className={phone ? 'w-4 h-4' : 'w-5 h-5'} />
                  <span>{t(label)}</span>
                </button>
              );
            })}
          </div>
          {showSearchTools && (
            <>
              <div className={`relative ${phone ? 'w-full' : 'flex-1 min-w-[280px]'}`}>
                <Search className={`pointer-events-none absolute top-1/2 -translate-y-1/2 start-4 text-neutral-400 ${phone ? 'w-4 h-4' : 'w-5 h-5'}`} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setAddingCustom(false);
                  }}
                  placeholder={t('Search mosque or city')}
                  className={`w-full bg-white/5 border border-white/15 text-white placeholder:text-neutral-500 ${
                    phone ? 'ps-10 pe-3 py-2.5 rounded-xl text-sm' : 'ps-12 pe-4 py-3.5 rounded-2xl text-[20px]'
                  }`}
                />
              </div>
              <button
                onClick={nearbyLocations ? () => setNearbyLocations(null) : findNearest}
                disabled={locating}
                className={`inline-flex items-center justify-center gap-2 border font-medium whitespace-nowrap cursor-pointer ${
                  phone ? 'flex-1 px-3 py-2.5 rounded-xl text-xs' : 'shrink-0 px-5 py-3.5 rounded-2xl text-[20px]'
                } ${toggle(!!nearbyLocations)}`}
              >
                <LocateFixed className={phone ? 'w-4 h-4' : 'w-5 h-5'} />
                <span>{locating ? t('Locating…') : nearbyLocations ? t('Browse list') : t('Closest mosque')}</span>
              </button>
              <button
                onClick={() => setAddingCustom((v) => !v)}
                aria-pressed={addingCustom}
                className={`inline-flex items-center justify-center gap-2 border font-medium whitespace-nowrap cursor-pointer ${
                  phone ? 'flex-1 px-3 py-2.5 rounded-xl text-xs' : 'shrink-0 px-5 py-3.5 rounded-2xl text-[20px]'
                } ${toggle(addingCustom)}`}
              >
                <Plus className={phone ? 'w-4 h-4' : 'w-5 h-5'} />
                <span>{t('Add a place')}</span>
              </button>
            </>
          )}
        </div>

        {gpsError && (
          <div className={`shrink-0 text-rose-300 ${phone ? 'text-xs mb-2' : 'text-[18px] mb-3'}`}>{gpsError}</div>
        )}

        {addingCustom ? (
          <form onSubmit={handleSaveCustom} className={`flex-1 overflow-y-auto space-y-4 ${phone ? 'p-1' : 'p-2 max-w-[820px]'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className={`text-neutral-300 font-medium ${phone ? 'text-xs' : 'text-[18px]'}`}>{t('Mosque or place name *')}</span>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={t('e.g. East London Mosque or Home Prayer Room')}
                  className={`w-full bg-white/5 border border-white/15 text-white placeholder:text-neutral-500 ${
                    phone ? 'px-3 py-2.5 rounded-xl text-sm' : 'px-4 py-3 rounded-2xl text-[20px]'
                  }`}
                />
              </label>
              <label className="block space-y-1">
                <span className={`text-neutral-300 font-medium ${phone ? 'text-xs' : 'text-[18px]'}`}>{t('City or suburb')}</span>
                <input
                  type="text"
                  value={customCountry}
                  onChange={(e) => setCustomCountry(e.target.value)}
                  placeholder={t('e.g. London or Auburn')}
                  className={`w-full bg-white/5 border border-white/15 text-white placeholder:text-neutral-500 ${
                    phone ? 'px-3 py-2.5 rounded-xl text-sm' : 'px-4 py-3 rounded-2xl text-[20px]'
                  }`}
                />
              </label>
              <label className="block space-y-1">
                <span className={`text-neutral-300 font-medium ${phone ? 'text-xs' : 'text-[18px]'}`}>{t('Latitude (e.g. 51.5186)')}</span>
                <input
                  type="number"
                  step="any"
                  value={customLat}
                  onChange={(e) => setCustomLat(e.target.value)}
                  className={`w-full bg-white/5 border border-white/15 text-white ${
                    phone ? 'px-3 py-2.5 rounded-xl text-sm' : 'px-4 py-3 rounded-2xl text-[20px]'
                  }`}
                />
              </label>
              <label className="block space-y-1">
                <span className={`text-neutral-300 font-medium ${phone ? 'text-xs' : 'text-[18px]'}`}>{t('Longitude (e.g. -0.0664)')}</span>
                <input
                  type="number"
                  step="any"
                  value={customLng}
                  onChange={(e) => setCustomLng(e.target.value)}
                  className={`w-full bg-white/5 border border-white/15 text-white ${
                    phone ? 'px-3 py-2.5 rounded-xl text-sm' : 'px-4 py-3 rounded-2xl text-[20px]'
                  }`}
                />
              </label>
            </div>
            {customError && <div className="text-rose-300 text-sm">{customError}</div>}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={detectCustomGps}
                className={`inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer ${
                  phone ? 'px-3.5 py-2.5 rounded-xl text-xs' : 'px-5 py-3 rounded-2xl text-[20px]'
                }`}
              >
                <LocateFixed className={phone ? 'w-4 h-4' : 'w-5 h-5'} />
                <span>{t('Auto-detect GPS')}</span>
              </button>
              <button
                type="submit"
                className={`bg-accent hover:bg-accent-hover text-neutral-950 font-medium cursor-pointer ${
                  phone ? 'px-4 py-2.5 rounded-xl text-xs' : 'px-6 py-3 rounded-2xl text-[20px]'
                }`}
              >
                {t('Save and use this mosque')}
              </button>
              <button
                type="button"
                onClick={() => setAddingCustom(false)}
                className={`bg-white/10 hover:bg-white/20 text-neutral-300 font-medium cursor-pointer ${
                  phone ? 'px-4 py-2.5 rounded-xl text-xs' : 'px-5 py-3 rounded-2xl text-[20px]'
                }`}
              >
                {t('Cancel')}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Pinned & Recent quick-switch bar */}
            {!nearbyLocations && !isSearching && quickLocations.some((loc) => loc.id !== selectedMosque.id) && (
              <div className={`shrink-0 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] ${phone ? 'mb-2.5 pb-0.5' : 'mb-3.5 pb-1'}`}>
                <span className={`shrink-0 text-neutral-400 font-medium inline-flex items-center gap-1.5 ${phone ? 'text-[11px]' : 'text-[18px]'}`}>
                  <Star className={`${phone ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-neutral-400`} />
                  <span>{t('Pinned & recent')}</span>
                </span>
                {quickLocations.map((loc) => {
                  const isSel = loc.id === selectedMosque.id;
                  const isPin = pinnedIds.includes(loc.id);
                  const localT = loc.isWorldCity ? formatLocationLocalTime(loc, clockTick) : null;
                  return (
                    <button
                      key={`quick-${loc.id}`}
                      onClick={() => onSelect(loc)}
                      className={`shrink-0 inline-flex items-center gap-2 border font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        phone ? 'px-3 py-1.5 rounded-xl text-xs' : 'px-4 py-2 rounded-xl text-[18px]'
                      } ${choice(isSel)}`}
                    >
                      {isPin && <Star className={`${phone ? 'w-3 h-3' : 'w-4 h-4'} text-neutral-300 fill-current shrink-0`} />}
                      <span>{mosqueDisplayName(loc, i18n.isArabic)}</span>
                      {localT && (
                        <bdi dir="ltr" className={`font-sans tabular-nums text-neutral-400 ${phone ? 'text-[11px]' : 'text-[16px]'}`}>
                          {i18n.time(localT)}
                        </bdi>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Sub-tabs: Australian States OR World Regions */}
            {!nearbyLocations && !isSearching && mode === 'mosques' && pickerStates.length > 1 && (
              <div className={`shrink-0 flex flex-wrap ${phone ? 'gap-1.5 mb-3' : 'gap-3 mb-4 p-1.5'}`}>
                {pickerStates.map((s) => {
                  const isShown = s === shownPickerState;
                  return (
                    <button
                      key={s}
                      ref={isShown ? pickerTabButtonRef : undefined}
                      onFocus={(e) => {
                        if (!isShown && pickerListRef.current?.contains(e.relatedTarget as Node | null)) {
                          pickerTabButtonRef.current?.focus();
                        } else {
                          setPickerState(s);
                        }
                      }}
                      onClick={() => setPickerState(s)}
                      className={`flex-1 border font-medium whitespace-nowrap transition cursor-pointer ${
                        phone ? 'px-2.5 py-2 rounded-xl text-xs' : 'px-4 py-3 rounded-2xl text-[22px]'
                      } ${toggle(isShown)}`}
                    >
                      {s}{' '}
                      <span className={`font-normal text-neutral-400 ${phone ? 'text-[11px]' : 'text-[18px]'}`}>
                        {stateCounts[s] ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {!nearbyLocations && !isSearching && mode === 'world' && (
              <>
                <div className={`shrink-0 flex flex-wrap ${phone ? 'gap-1.5 mb-2' : 'gap-3 mb-3 p-1.5'}`}>
                  {WORLD_REGIONS.map((region) => {
                    const isShown = region === shownPickerRegion;
                    return (
                      <button
                        key={region}
                        ref={isShown ? pickerTabButtonRef : undefined}
                        onFocus={(e) => {
                          if (!isShown && pickerListRef.current?.contains(e.relatedTarget as Node | null)) {
                            pickerTabButtonRef.current?.focus();
                          } else {
                            setPickerRegion(region);
                            setPickerCountry(null);
                          }
                        }}
                        onClick={() => {
                          setPickerRegion(region);
                          setPickerCountry(null);
                        }}
                        className={`flex-1 border font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                          phone ? 'px-2.5 py-2 rounded-xl text-xs' : 'px-4 py-3 rounded-2xl text-[22px]'
                        } ${toggle(isShown)}`}
                      >
                        {t(region)}{' '}
                        <span className={`font-normal text-neutral-400 ${phone ? 'text-[11px]' : 'text-[18px]'}`}>
                          {regionCounts[region] ?? 0}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Country sub-filter row inside the selected region */}
                {regionCountries.length > 1 && (
                  <div className={`shrink-0 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:thin] ${phone ? 'mb-2.5 pb-1' : 'mb-3.5 pb-1.5'}`}>
                    <button
                      onClick={() => {
                        setPickerCountry(null);
                        pickerListRef.current?.scrollTo({ top: 0 });
                      }}
                      aria-pressed={activeCountry === null}
                      className={`shrink-0 border font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                        phone ? 'px-2.5 py-1 rounded-lg text-[11px]' : 'px-3.5 py-1.5 rounded-xl text-[18px]'
                      } ${toggle(activeCountry === null)}`}
                    >
                      {t('All countries')}
                    </button>
                    {regionCountries.map((c) => {
                      const active = activeCountry === c.country;
                      return (
                        <button
                          key={c.country}
                          onClick={() => {
                            setPickerCountry(c.country);
                            pickerListRef.current?.scrollTo({ top: 0 });
                          }}
                          aria-pressed={active}
                          className={`shrink-0 border font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
                            phone ? 'px-2.5 py-1 rounded-lg text-[11px]' : 'px-3.5 py-1.5 rounded-xl text-[18px]'
                          } ${toggle(active)}`}
                        >
                          {i18n.isArabic && c.countryAr ? c.countryAr : c.country}
                          {c.count > 1 && (
                            <span className="ms-1.5 text-neutral-400">
                              {c.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            <div className="flex gap-4 flex-1 min-h-0">
              <div
                ref={pickerListRef}
                data-tv-center-focus
                className={`flex-1 grid overflow-y-auto ${
                  phone ? 'grid-cols-1 gap-2 pe-1' : 'grid-cols-[repeat(auto-fill,minmax(380px,1fr))] gap-3 p-2'
                }`}
              >
                {pickerItems.length === 0 ? (
                  <div className={`col-span-full text-center text-neutral-400 py-8 ${phone ? 'text-sm' : 'text-[24px]'}`}>
                    {t('No mosques match your search')}
                  </div>
                ) : (
                  pickerItems.map((m) => {
                    const isSelected = m.id === selectedMosque.id;
                    const isPinned = pinnedIds.includes(m.id);
                    const localTime = m.isWorldCity ? formatLocationLocalTime(m, clockTick) : null;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-stretch p-1 rounded-2xl border [--focus-offset:0px] transition-colors duration-150 ${choice(isSelected)}`}
                      >
                        <button
                          ref={isSelected ? selectedButtonRef : undefined}
                          onClick={() => onSelect(m)}
                          className={`flex-1 min-w-0 flex flex-col justify-center rounded-xl text-start text-white cursor-pointer ${
                            phone ? 'px-3 py-2' : 'px-5 py-3'
                          }`}
                        >
                          <div className={`font-medium leading-snug ${phone ? 'text-sm' : 'text-[22px]'}`}>
                            {mosqueDisplayName(m, i18n.isArabic)}
                          </div>
                          <div className={`text-neutral-400 flex items-center justify-between gap-3 ${phone ? 'text-xs mt-0.5' : 'text-[18px] mt-1'}`}>
                            <span>{mosqueLocationLabel(m, i18n.isArabic)}</span>
                            {m.distanceKm !== undefined ? (
                              <span className="font-sans tabular-nums text-neutral-200 shrink-0">
                                {m.distanceKm} {t('km')}
                              </span>
                            ) : localTime ? (
                              <bdi dir="ltr" className="font-sans tabular-nums text-neutral-200 shrink-0">
                                {i18n.time(localTime)}
                              </bdi>
                            ) : null}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(m.id)}
                          aria-pressed={isPinned}
                          title={t(isPinned ? 'Unpin location' : 'Pin location')}
                          aria-label={t(isPinned ? 'Unpin location' : 'Pin location')}
                          className={`shrink-0 flex items-center justify-center rounded-xl cursor-pointer transition-colors duration-150 ${
                            phone ? 'px-3' : 'px-4'
                          } ${isPinned ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'}`}
                        >
                          <Star className={`${phone ? 'w-4 h-4' : 'w-5 h-5'} ${isPinned ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              {!phone && pickerItems.length > 8 && <ScrollArrows listRef={pickerListRef} t={t} />}
            </div>

            {/* Settings that change the times or the date, not which mosque: under the list, and under its
                scroll arrows, so Down on the remote reaches them without walking through every mosque */}
            <div className={`shrink-0 flex items-center border-t border-white/10 ${phone ? 'gap-2 pt-3 mt-3 overflow-x-auto [scrollbar-width:none]' : 'flex-wrap justify-end gap-3 pt-5 mt-4'}`}>
              <HijriAdjust size={phone ? 'sm' : 'tv'} />
              {mode === 'world' && (
                <>
                  <button onClick={cycleCalcMethod} className={`${setting} ${QUIET}`} title={t('Calculation method')}>
                    {t('Method')}: <span className="text-white">{calcMethodLabel}</span>
                  </button>
                  <button
                    onClick={() => updateCalc({ asrSchool: calcSettings.asrSchool === 'hanafi' ? 'standard' : 'hanafi' })}
                    className={`${setting} ${QUIET}`}
                    title={t('Asr juristic method')}
                  >
                    {t('Asr')}: <span className="text-white">{t(calcSettings.asrSchool === 'hanafi' ? 'Hanafi' : 'Standard')}</span>
                  </button>
                  <button
                    onClick={() => updateCalc({ showWorldIqamah: !calcSettings.showWorldIqamah })}
                    aria-pressed={calcSettings.showWorldIqamah}
                    className={`${setting} ${QUIET}`}
                    title={t('Show Iqamah for world cities')}
                  >
                    {t('Iqamah')}: <span className="text-white">{t(calcSettings.showWorldIqamah ? 'On' : 'Off')}</span>
                  </button>
                  <button onClick={cycleMinuteOffset} className={`${setting} ${QUIET}`} title={t('Fine-tune calculated prayer times')}>
                    {t('Adjust')}: <bdi dir="ltr" className="text-white tabular-nums">{t('{n} min', { n: offsetLabel })}</bdi>
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

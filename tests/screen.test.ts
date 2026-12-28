import { beforeEach, describe, expect, it } from 'vitest';
import { addAnnouncement, ANNOUNCEMENT_KINDS, currentAnnouncements, getAnnouncements, KIND_LABELS, lastDay, removeAnnouncement, TEXT_MAX } from '../src/shared/utils/announcements';
import { readSyncStatus, syncNote } from '../src/shared/utils/syncStatus';
import { getSunSlide, isSunSlideTurn, saveSunSlide } from '../src/shared/utils/tvSettings';
import { AR } from '../src/shared/i18n.ar';

beforeEach(() => localStorage.clear());

describe('mosque announcements', () => {
  const today = '2026-12-28';

  it('show until the end of their last day, then disappear', () => {
    expect(lastDay(today, 1)).toBe(today);
    expect(lastDay(today, 7)).toBe('2027-01-03');
    addAnnouncement({ kind: 'class', text: 'Tajweed', after: 'Isha', until: lastDay(today, 3) }, today);
    const shown = (day: string) => currentAnnouncements(getAnnouncements(), day).length;
    expect([shown(today), shown('2026-12-30'), shown('2026-12-31')]).toEqual([1, 1, 0]);
  });

  it('put a Janazah first, and keep one without an end until it is removed', () => {
    const notice = addAnnouncement({ kind: 'notice', text: 'Car park closed', after: null, until: null }, today)!;
    addAnnouncement({ kind: 'janazah', text: '', after: 'Dhuhr', until: today }, today);
    expect(currentAnnouncements(getAnnouncements(), today).map((a) => a.kind)).toEqual(['janazah', 'notice']);
    expect(currentAnnouncements(getAnnouncements(), '2030-01-01').map((a) => a.id)).toEqual([notice.id]);
    removeAnnouncement(notice.id);
    expect(getAnnouncements().map((a) => a.kind)).toEqual(['janazah']);
  });

  it('forget the ones that are over when another is added, and ignore empty or damaged ones', () => {
    addAnnouncement({ kind: 'notice', text: 'Old', after: null, until: '2026-12-01' }, '2026-12-01');
    expect(addAnnouncement({ kind: 'notice', text: '   ', after: null, until: null }, today)).toBeNull();
    addAnnouncement({ kind: 'notice', text: 'x'.repeat(200), after: null, until: null }, today);
    expect(getAnnouncements().map((a) => a.text.length)).toEqual([TEXT_MAX]);
    localStorage.setItem('daily_hadith_announcements_v1', '[{"id":"1","kind":"advert","text":"x"},null,5]');
    expect(getAnnouncements()).toEqual([]);
    localStorage.setItem('daily_hadith_announcements_v1', '{broken');
    expect(getAnnouncements()).toEqual([]);
  });

  it('have an Arabic name for every kind', () => {
    expect(ANNOUNCEMENT_KINDS.filter((k) => !(KIND_LABELS[k] in AR))).toEqual([]);
  });
});

describe('note about old prayer times', () => {
  const at = (checked: string, data: string, shown: string, today: string) => syncNote({ checked, data }, shown, today);

  it('says nothing while the nightly sync works, however long the times stay the same', () => {
    expect(at('2026-12-28', '2026-11-04', '2026-11-04', '2026-12-28')).toBeNull();
    expect(at('2026-12-25', '2026-11-04', '2026-11-04', '2026-12-28')).toBeNull();
  });

  it('says so once the sync has failed for more than three days', () => {
    expect(at('2026-12-24', '2026-11-04', '2026-11-04', '2026-12-28')).toEqual({ kind: 'old', checked: '2026-12-24' });
  });

  it('asks for a reload when the site has newer times than this screen, from the next day', () => {
    expect(at('2026-12-28', '2026-12-28', '2026-12-20', '2026-12-28')).toBeNull();
    expect(at('2026-12-29', '2026-12-28', '2026-12-20', '2026-12-29')).toEqual({ kind: 'reload' });
  });

  it('stays quiet without a readable status', () => {
    expect(syncNote(null, '2026-12-01', '2026-12-28')).toBeNull();
    expect([readSyncStatus(null), readSyncStatus({}), readSyncStatus({ checked: 'today', data: 1 })]).toEqual([null, null, null]);
  });
});

describe('sun path between the Hadiths', () => {
  it('comes after every fifth Hadith, unless turned off', () => {
    expect([0, 1, 4, 5, 6, 10].map((n) => isSunSlideTurn(n, true))).toEqual([false, false, false, true, false, true]);
    expect(isSunSlideTurn(5, false)).toBe(false);
    expect(getSunSlide()).toBe(true);
    saveSunSlide(false);
    expect(getSunSlide()).toBe(false);
  });
});

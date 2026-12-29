import { beforeEach, describe, expect, it } from 'vitest';
import { readSyncStatus, syncNote } from '../src/shared/utils/syncStatus';
import { getSunSlide, isSunSlideTurn, saveSunSlide } from '../src/shared/utils/tvSettings';
import { AR } from '../src/shared/i18n.ar';

beforeEach(() => localStorage.clear());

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

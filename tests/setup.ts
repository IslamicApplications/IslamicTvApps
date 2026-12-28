import { vi } from 'vitest';

// The tests check exact times, so they run on a frozen copy of the prayer data (14 October
// 2026). The real files change whenever a mosque changes its timetable; those are checked
// for being plausible, not for exact times, in tests/syncedData.test.ts.
vi.mock('../src/shared/data/awqat.json', () => import('./fixtures/awqat.json'));
vi.mock('../src/shared/data/mosqueTimetables.json', () => import('./fixtures/mosqueTimetables.json'));

// Node has no localStorage or window events; the app only needs these basics in tests
const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
};
if (!(globalThis as any).window) (globalThis as any).window = globalThis;
if (!(globalThis as any).dispatchEvent) {
  const events = new EventTarget();
  for (const name of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) {
    (globalThis as any)[name] = events[name].bind(events);
  }
}

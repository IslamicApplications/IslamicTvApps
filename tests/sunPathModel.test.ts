import { describe, expect, it } from 'vitest';
import { baseMesh, LAMPS, MAT, mosqueMesh, VERTEX_FLOATS } from '../src/shared/components/tv/sunPathModel';

describe('mosque of the 3D sun path', () => {
  const data = mosqueMesh();
  const corners = Array.from({ length: data.length / VERTEX_FLOATS }, (_, i) => data.subarray(i * VERTEX_FLOATS, (i + 1) * VERTEX_FLOATS));

  it('is made of whole triangles with sound numbers, and few enough for a TV', () => {
    expect(data.length % (3 * VERTEX_FLOATS)).toBe(0);
    expect(data.every(Number.isFinite)).toBe(true);
    expect(corners.length / 3).toBeLessThan(60_000);
    const materials = new Set<number>(Object.values(MAT));
    expect(corners.every((c) => materials.has(c[8]) && c[9] >= 0 && c[9] <= 1)).toBe(true);
    expect(corners.every((c) => Math.abs(Math.hypot(c[3], c[4], c[5]) - 1) < 0.02)).toBe(true);
  });

  it('stands on its round base, inside the compass ring and under the sky', () => {
    expect(corners.reduce((most, c) => Math.max(most, Math.hypot(c[0], c[1])), -Infinity)).toBeLessThan(0.93);
    expect(corners.reduce((least, c) => Math.min(least, c[2]), Infinity)).toBeGreaterThanOrEqual(0);
    expect(corners.reduce((most, c) => Math.max(most, c[2]), -Infinity)).toBeLessThan(0.75);
    expect(LAMPS.every(([x, y]) => Math.hypot(x, y) < 0.86)).toBe(true);
    const base = baseMesh();
    for (let i = 2; i < base.length; i += VERTEX_FLOATS) expect(base[i]).toBeLessThanOrEqual(0);
  });

  it('leaves the line to the Qibla free of trees', () => {
    const plants = corners.filter((c) => c[8] === MAT.leaf || c[8] === MAT.frond || c[8] === MAT.trunk);
    expect(plants.filter((c) => c[1] > 0.45 && c[1] < 0.8 && Math.abs(c[0]) < 0.06)).toEqual([]);
  });

  it('is the same every time', () => {
    expect(mosqueMesh()).toBe(data);
  });
});

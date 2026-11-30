import { describe, expect, it } from 'vitest';
import { dayKey, daysBetween, median } from '../../src/core/stats';

describe('stats', () => {
  it('median', () => {
    expect(median([])).toBeNull();
    expect(median([3])).toBe(3);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(3); // 2,5 arrondi
  });

  it('dayKey en heure locale (Paris)', () => {
    expect(dayKey(new Date('2026-11-29T23:30:00Z').getTime())).toBe('2026-11-30');
  });

  it('daysBetween compte les jours calendaires, changement d’heure compris', () => {
    const before = new Date('2026-10-24T23:50:00+02:00').getTime();
    const after = new Date('2026-10-25T00:10:00+02:00').getTime(); // 20 min plus tard, jour suivant
    expect(daysBetween(before, after)).toBe(1);
    const a = new Date('2026-10-20T12:00:00+02:00').getTime();
    const b = new Date('2026-10-30T12:00:00+01:00').getTime(); // passage à l'heure d'hiver
    expect(daysBetween(a, b)).toBe(10);
  });
});

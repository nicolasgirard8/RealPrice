import type { Cents, Observation } from './types';

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Jour calendaire local « AAAA-MM-JJ ». */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Nombre de jours calendaires entre deux instants (insensible aux changements d'heure). */
export function daysBetween(fromTs: number, toTs: number): number {
  const utc = (ts: number) => {
    const d = new Date(ts);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(toTs) - utc(fromTs)) / DAY_MS);
}

/** Médiane arrondie au centime ; null si la liste est vide. */
export function median(values: Cents[]): Cents | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/** Un seul relevé par jour (le dernier de la journée), triés du plus ancien au plus récent. */
export function dailyObservations(observations: Observation[]): Observation[] {
  const byDay = new Map<string, Observation>();
  for (const o of [...observations].sort((a, b) => a.ts - b.ts)) byDay.set(dayKey(o.ts), o);
  return [...byDay.values()];
}

/**
 * Relevés des `days` jours précédant `now`, jour de `now` exclu
 * (ex. 30 → du jour J-30 au jour J-1 inclus).
 */
export function previousDays(observations: Observation[], now: number, days: number): Observation[] {
  return observations.filter((o) => {
    const age = daysBetween(o.ts, now);
    return age >= 1 && age <= days;
  });
}

/** Relevés des `days` derniers jours, jour de `now` inclus (pour le graphique). */
export function lastDays(observations: Observation[], now: number, days: number): Observation[] {
  return observations.filter((o) => {
    const age = daysBetween(o.ts, now);
    return age >= 0 && age < days;
  });
}

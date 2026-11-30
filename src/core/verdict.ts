import { formatPrice } from './price';
import { dailyObservations, daysBetween, median, previousDays } from './stats';
import type { Cents, Observation } from './types';

/**
 * Seuils du verdict (voir SPEC.md). Exprimés en pourcentages entiers pour faire
 * les comparaisons en arithmétique entière sur les centimes.
 */
export const THRESHOLDS = {
  /** Moins de N relevés (jours distincts, relevé du jour compris) ⇒ pas assez de données. */
  minObservations: 3,
  /** Historique de moins de N jours ⇒ pas assez de données. */
  minHistoryDays: 14,
  /** Prix barré > plus bas 30 j + 5 % ⇒ prix gonflé. */
  strikeOverMin30Pct: 5,
  /** Plus de 10 % sous la médiane 90 j (et au plus bas 30 j) ⇒ vraie promo. */
  trueDealBelowMedianPct: 10,
  /** Tolérance pour « être au plus bas des 30 jours ». */
  min30TolerancePct: 1,
} as const;

export type VerdictStatus = 'vraie-promo' | 'promo-legere' | 'prix-gonfle' | 'donnees-insuffisantes';

export const VERDICT_LABELS: Record<VerdictStatus, string> = {
  'vraie-promo': 'Vraie promo',
  'promo-legere': 'Promo légère',
  'prix-gonfle': 'Prix gonflé',
  'donnees-insuffisantes': 'Pas assez de données',
};

export const DISCLAIMER = 'selon nos relevés';

/**
 * Contrôle de la règle des 30 jours (art. L112-1-1 du Code de la consommation) :
 * le prix de référence d'une réduction doit être le plus bas pratiqué dans les
 * 30 jours précédents.
 */
export type Rule30Status =
  | 'conforme'
  | 'non-conforme'
  /** Aucun prix barré affiché : pas de réduction annoncée. */
  | 'sans-objet'
  /** Aucun relevé dans les 30 jours précédents. */
  | 'inconnu';

export interface Rule30Check {
  status: Rule30Status;
  strikePriceCents: Cents | null;
  min30Cents: Cents | null;
  /** Écart du prix barré au plus bas 30 j, en % (positif = prix barré plus haut). */
  strikeOverMin30Pct: number | null;
}

export interface Verdict {
  status: VerdictStatus;
  label: string;
  disclaimer: typeof DISCLAIMER;
  reasons: string[];
  rule30: Rule30Check;
  stats: {
    /** Jours distincts avec un relevé, jour courant compris. */
    observationCount: number;
    /** Jours entre le plus ancien relevé et aujourd'hui. */
    historyDays: number;
    median90Cents: Cents | null;
    min30Cents: Cents | null;
    /** Écart du prix actuel à la médiane 90 j, en % (positif = sous la médiane). */
    belowMedian90Pct: number | null;
  };
}

export interface VerdictInput {
  current: { priceCents: Cents; strikePriceCents: Cents | null };
  /** Historique enregistré. Les relevés du jour sont ignorés : le prix courant les remplace. */
  history: Observation[];
  now: number;
}

const pct = (value: number, ref: number) => Math.round(((value - ref) / ref) * 1000) / 10;

export function computeVerdict({ current, history, now }: VerdictInput): Verdict {
  const T = THRESHOLDS;
  const past = dailyObservations(history).filter((o) => daysBetween(o.ts, now) >= 1);

  const observationCount = past.length + 1;
  const historyDays = past.length ? daysBetween(past[0]!.ts, now) : 0;

  const median90 = median(previousDays(past, now, 90).map((o) => o.priceCents));
  const prev30 = previousDays(past, now, 30).map((o) => o.priceCents);
  const min30 = prev30.length ? Math.min(...prev30) : null;

  const price = current.priceCents;
  const strike = current.strikePriceCents !== null && current.strikePriceCents > price ? current.strikePriceCents : null;

  const rule30 = checkRule30(strike, min30);
  const stats = {
    observationCount,
    historyDays,
    median90Cents: median90,
    min30Cents: min30,
    belowMedian90Pct: median90 !== null ? -pct(price, median90) : null,
  };
  const make = (status: VerdictStatus, reasons: string[]): Verdict => ({
    status,
    label: VERDICT_LABELS[status],
    disclaimer: DISCLAIMER,
    reasons,
    rule30,
    stats,
  });

  // 1. Pas assez de données.
  const insufficient: string[] = [];
  if (observationCount < T.minObservations) {
    insufficient.push(`${observationCount} relevé${observationCount > 1 ? 's' : ''} seulement (minimum ${T.minObservations}).`);
  }
  if (historyDays < T.minHistoryDays) {
    insufficient.push(`Historique de ${historyDays} jour${historyDays > 1 ? 's' : ''} seulement (minimum ${T.minHistoryDays}).`);
  }
  if (insufficient.length === 0 && median90 === null) {
    insufficient.push('Aucun relevé dans les 90 derniers jours.');
  }
  if (insufficient.length || median90 === null) return make('donnees-insuffisantes', insufficient);

  // 2. Prix gonflé.
  const inflated: string[] = [];
  if (rule30.status === 'non-conforme') {
    inflated.push(
      `Prix barré (${formatPrice(strike!)}) supérieur de ${rule30.strikeOverMin30Pct} % au plus bas des 30 derniers jours (${formatPrice(min30!)}).`,
    );
  }
  if (price > median90) {
    inflated.push(`Prix actuel au-dessus du prix médian des 90 derniers jours (${formatPrice(median90)}).`);
  }
  if (inflated.length) return make('prix-gonfle', inflated);

  // 3. Vraie promo : plus de 10 % sous la médiane ET au plus bas des 30 jours.
  const wellBelowMedian = price * 100 < median90 * (100 - T.trueDealBelowMedianPct);
  const atMin30 = min30 !== null && price * 100 <= min30 * (100 + T.min30TolerancePct);
  const belowText = `${stats.belowMedian90Pct} % sous le prix médian des 90 derniers jours (${formatPrice(median90)})`;

  if (wellBelowMedian && atMin30) {
    return make('vraie-promo', [`Prix ${belowText}.`, 'Prix au plus bas des 30 derniers jours.']);
  }

  // 4. Promo légère : entre 0 et 10 % sous la médiane, ou plus de 10 % mais pas au plus bas des 30 jours.
  const reasons = [price === median90 ? `Prix égal au prix médian des 90 derniers jours (${formatPrice(median90)}).` : `Prix ${belowText}.`];
  if (wellBelowMedian && !atMin30) {
    reasons.push(
      min30 === null
        ? 'Aucun relevé dans les 30 derniers jours pour confirmer le plus bas.'
        : `Mais pas au plus bas des 30 derniers jours (${formatPrice(min30)}).`,
    );
  }
  return make('promo-legere', reasons);
}

export function checkRule30(strike: Cents | null, min30: Cents | null): Rule30Check {
  if (strike === null) return { status: 'sans-objet', strikePriceCents: null, min30Cents: min30, strikeOverMin30Pct: null };
  if (min30 === null) return { status: 'inconnu', strikePriceCents: strike, min30Cents: null, strikeOverMin30Pct: null };
  const over = pct(strike, min30);
  const compliant = strike * 100 <= min30 * (100 + THRESHOLDS.strikeOverMin30Pct);
  return { status: compliant ? 'conforme' : 'non-conforme', strikePriceCents: strike, min30Cents: min30, strikeOverMin30Pct: over };
}

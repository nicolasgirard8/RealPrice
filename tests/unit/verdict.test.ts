import { describe, expect, it } from 'vitest';
import { checkRule30, computeVerdict, DISCLAIMER } from '../../src/core/verdict';
import type { Observation } from '../../src/core/types';

// 30 novembre 2026, 12 h (heure de Paris).
const NOW = new Date('2026-11-30T12:00:00+01:00').getTime();
const DAY = 24 * 60 * 60 * 1000;

const obs = (daysAgo: number, euros: number, strikeEuros: number | null = null): Observation => ({
  ts: NOW - daysAgo * DAY,
  priceCents: Math.round(euros * 100),
  strikePriceCents: strikeEuros === null ? null : Math.round(strikeEuros * 100),
});

/** Historique stable : 100 € relevés tous les 5 jours sur 60 jours. */
const stable100 = (from = 60, to = 5) => {
  const out: Observation[] = [];
  for (let d = from; d >= to; d -= 5) out.push(obs(d, 100));
  return out;
};

const verdict = (euros: number, history: Observation[], strikeEuros: number | null = null) =>
  computeVerdict({
    current: { priceCents: Math.round(euros * 100), strikePriceCents: strikeEuros === null ? null : Math.round(strikeEuros * 100) },
    history,
    now: NOW,
  });

describe('pas assez de données', () => {
  it('aucun historique', () => {
    const v = verdict(80, []);
    expect(v.status).toBe('donnees-insuffisantes');
    expect(v.stats.observationCount).toBe(1);
  });

  it('moins de 3 relevés, même sur une longue période', () => {
    const v = verdict(80, [obs(40, 100)]);
    expect(v.status).toBe('donnees-insuffisantes');
    expect(v.reasons.join(' ')).toMatch(/2 relevés/);
  });

  it('historique de moins de 14 jours, même avec beaucoup de relevés', () => {
    const v = verdict(80, [obs(13, 100), obs(10, 100), obs(7, 100), obs(3, 100)]);
    expect(v.status).toBe('donnees-insuffisantes');
    expect(v.reasons.join(' ')).toMatch(/13 jours/);
  });

  it('limite : exactement 3 relevés sur exactement 14 jours suffisent', () => {
    const v = verdict(100, [obs(14, 100), obs(7, 100)]);
    expect(v.stats).toMatchObject({ observationCount: 3, historyDays: 14 });
    expect(v.status).not.toBe('donnees-insuffisantes');
  });

  it('plusieurs relevés le même jour comptent pour un seul', () => {
    const v = verdict(100, [obs(20, 100), obs(20.1, 101), obs(20.2, 99)]);
    expect(v.stats.observationCount).toBe(2);
    expect(v.status).toBe('donnees-insuffisantes');
  });

  it('les relevés du jour sont remplacés par le prix courant', () => {
    const today = { ts: NOW - 60_000, priceCents: 5000, strikePriceCents: null };
    const v = verdict(100, [obs(20, 100), today]);
    expect(v.stats.observationCount).toBe(2);
  });

  it('aucun relevé dans les 90 derniers jours', () => {
    const v = verdict(80, [obs(200, 100), obs(150, 100), obs(120, 100)]);
    expect(v.status).toBe('donnees-insuffisantes');
    expect(v.stats.median90Cents).toBeNull();
  });
});

describe('prix gonflé', () => {
  it('prix barré supérieur de plus de 5 % au plus bas des 30 jours', () => {
    // Plus bas 30 j = 100 €, prix barré 105,01 € (+5,01 %).
    const v = verdict(90, stable100(), 105.01);
    expect(v.status).toBe('prix-gonfle');
    expect(v.rule30.status).toBe('non-conforme');
  });

  it('limite : prix barré exactement 5 % au-dessus n’est pas gonflé', () => {
    const v = verdict(90, stable100(), 105);
    expect(v.rule30.status).toBe('conforme');
    expect(v.status).not.toBe('prix-gonfle');
  });

  it('prix actuel au-dessus de la médiane des 90 jours, sans prix barré', () => {
    const v = verdict(100.01, stable100());
    expect(v.status).toBe('prix-gonfle');
    expect(v.reasons.join(' ')).toMatch(/au-dessus du prix médian/);
  });

  it('cas typique : prix remonté juste avant la « promo »', () => {
    // 100 € pendant 2 mois, 150 € la dernière semaine, puis « -20 % » sur 150 €.
    const history = [...stable100(60, 10), obs(7, 150, null), obs(3, 150, null)];
    const v = verdict(120, history, 150);
    expect(v.status).toBe('prix-gonfle');
    expect(v.rule30).toMatchObject({ status: 'non-conforme', min30Cents: 10000, strikePriceCents: 15000, strikeOverMin30Pct: 50 });
  });

  it('prime sur « vraie promo » : prix bas mais prix barré trompeur', () => {
    const v = verdict(70, stable100(), 200);
    expect(v.stats.belowMedian90Pct).toBe(30);
    expect(v.status).toBe('prix-gonfle');
  });
});

describe('promo légère', () => {
  it('prix égal à la médiane (0 %)', () => {
    const v = verdict(100, stable100());
    expect(v.status).toBe('promo-legere');
  });

  it('entre 0 et 10 % sous la médiane', () => {
    const v = verdict(95, stable100(), 100);
    expect(v.status).toBe('promo-legere');
    expect(v.stats.belowMedian90Pct).toBe(5);
  });

  it('limite : exactement 10 % sous la médiane n’est pas une vraie promo', () => {
    const v = verdict(90, stable100());
    expect(v.status).toBe('promo-legere');
  });

  it('plus de 10 % sous la médiane mais pas au plus bas des 30 jours', () => {
    // Médiane 90 j = 100 €, mais déjà vu à 80 € il y a 10 jours.
    const history = [...stable100(60, 15), obs(10, 80)];
    const v = verdict(85, history); // sans prix barré (sinon 100 € > 80 € +5 % ⇒ gonflé)
    expect(v.stats.median90Cents).toBe(10000);
    expect(v.stats.min30Cents).toBe(8000);
    expect(v.status).toBe('promo-legere');
    expect(v.reasons.join(' ')).toMatch(/pas au plus bas/);
  });

  it('plus de 10 % sous la médiane mais aucun relevé dans les 30 jours', () => {
    const history = [obs(80, 100), obs(60, 100), obs(40, 100)];
    const v = verdict(80, history, 100);
    expect(v.stats.min30Cents).toBeNull();
    expect(v.rule30.status).toBe('inconnu');
    expect(v.status).toBe('promo-legere');
  });
});

describe('vraie promo', () => {
  it('plus de 10 % sous la médiane et au plus bas des 30 jours', () => {
    const v = verdict(89.99, stable100(), 100);
    expect(v.status).toBe('vraie-promo');
    expect(v.rule30.status).toBe('conforme');
  });

  it('sans prix barré affiché : verdict sur le prix seul', () => {
    const v = verdict(80, stable100());
    expect(v.status).toBe('vraie-promo');
    expect(v.rule30.status).toBe('sans-objet');
  });

  it('tolérance de 1 % sur le plus bas des 30 jours', () => {
    const history = [...stable100(60, 15), obs(10, 80)];
    expect(verdict(80.8, history).status).toBe('vraie-promo'); // +1 % : toléré
    expect(verdict(80.81, history).status).toBe('promo-legere'); // au-delà
  });
});

describe('fenêtres de calcul', () => {
  it('médiane sur les 90 jours précédents uniquement', () => {
    // Anciens relevés à 300 € (> 90 j) ignorés.
    const history = [obs(200, 300), obs(150, 300), obs(120, 300), obs(91, 300), ...stable100()];
    expect(verdict(100, history).stats.median90Cents).toBe(10000);
  });

  it('médiane d’un nombre pair de relevés', () => {
    const history = [obs(40, 100), obs(30, 110), obs(20, 120), obs(10, 130)];
    expect(verdict(100, history).stats.median90Cents).toBe(11500);
  });

  it('plus bas sur les 30 jours précédents uniquement', () => {
    const history = [obs(45, 50), obs(31, 60), obs(30, 90), obs(10, 100)];
    expect(verdict(100, history).stats.min30Cents).toBe(9000);
  });

  it('une seule valeur par jour : le dernier relevé de la journée', () => {
    const history = [obs(20, 100), obs(10.3, 70), obs(10.1, 100)];
    expect(verdict(100, history).stats.min30Cents).toBe(10000);
  });
});

describe('message du badge', () => {
  it('précise toujours « selon nos relevés »', () => {
    for (const v of [verdict(80, []), verdict(150, stable100()), verdict(95, stable100()), verdict(80, stable100())]) {
      expect(v.disclaimer).toBe(DISCLAIMER);
      expect(DISCLAIMER).toBe('selon nos relevés');
    }
  });

  it('un « prix barré » inférieur au prix actuel est ignoré', () => {
    expect(verdict(95, stable100(), 50).rule30.status).toBe('sans-objet');
  });
});

describe('checkRule30', () => {
  it.each([
    [null, 10000, 'sans-objet'],
    [12000, null, 'inconnu'],
    [10500, 10000, 'conforme'],
    [10501, 10000, 'non-conforme'],
    [9000, 10000, 'conforme'],
  ] as const)('prix barré %p, plus bas 30 j %p → %s', (strike, min30, expected) => {
    expect(checkRule30(strike, min30).status).toBe(expected);
  });
});

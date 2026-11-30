import type { Cents } from './types';

/**
 * Convertit un prix affiché ou un prix JSON-LD en centimes.
 *
 * Formats gérés : « 1 299,99 € », « 1.299,99€ », « 1299€99 », « 299 € 99 »,
 * « 29,9 », « 1299.99 », « 1,299.99 », « 299 », nombre JS (299.99).
 * Renvoie null si aucun prix plausible n'est trouvé.
 */
export function parsePrice(input: unknown): Cents | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input >= 0 ? Math.round(input * 100) : null;
  }
  if (typeof input !== 'string') return null;

  // Normalise espaces (insécables, fines) et retire tout ce qui n'est pas utile.
  let s = input.replace(/[\s   ]+/g, ' ').trim();
  if (!s) return null;

  // Format « 1299€99 » ou « 1 299 € 99 » : le symbole sert de séparateur décimal.
  const euroSep = s.match(/(\d[\d .]*)\s*€\s*(\d{2})(?!\d)/);
  if (euroSep) {
    const intPart = euroSep[1]!.replace(/[ .]/g, '');
    return toCents(intPart, euroSep[2]!);
  }

  // Ne garde que le premier groupe de chiffres et séparateurs.
  const m = s.match(/\d[\d .,']*/);
  if (!m) return null;
  s = m[0].replace(/[ ']/g, '').replace(/[.,]$/, '');

  // Le dernier séparateur est décimal s'il est suivi de 1 ou 2 chiffres ;
  // suivi de 3 chiffres, c'est un séparateur de milliers (« 1.299 »).
  const lastSep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  const decimals = lastSep === -1 ? '' : s.slice(lastSep + 1);
  if (lastSep !== -1 && decimals.length >= 1 && decimals.length <= 2) {
    return toCents(s.slice(0, lastSep).replace(/[.,]/g, '') || '0', decimals);
  }
  return toCents(s.replace(/[.,]/g, ''), '0');
}

function toCents(intPart: string, decPart: string): Cents | null {
  if (!/^\d+$/.test(intPart) || !/^\d+$/.test(decPart)) return null;
  const dec = decPart.padEnd(2, '0').slice(0, 2);
  const value = Number(intPart) * 100 + Number(dec);
  return Number.isSafeInteger(value) ? value : null;
}

/** Formate des centimes en euros à la française : 129999 → « 1 299,99 € ». */
export function formatPrice(cents: Cents): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

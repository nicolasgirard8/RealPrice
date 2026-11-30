import { adapterFor } from '../adapters/registry';
import type { ProductData } from '../core/types';
import type { Request } from './protocol';

/** Plafond de vraisemblance : 1 000 000 € (au-delà, c'est une erreur d'extraction). */
const MAX_PRICE_CENTS = 100_000_000;
const MAX_TEXT = 500;
const MAX_URL = 2048;

const isPrice = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= MAX_PRICE_CENTS;
const isText = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isOptText = (v: unknown) => v === null || isText(v, 64);
const isKey = (v: unknown): v is string => isText(v, MAX_URL + 32);

/**
 * Les données d'une fiche proviennent d'une page web : on les vérifie avant de
 * les stocker (types, bornes, et URL appartenant bien au site déclaré).
 */
export function validateProduct(p: unknown): ProductData | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (!isText(o.name) || !isPrice(o.priceCents) || o.currency !== 'EUR') return null;
  if (o.strikePriceCents !== null && !isPrice(o.strikePriceCents)) return null;
  if (!isOptText(o.sku) || !isOptText(o.ean)) return null;
  if (o.ean !== null && !/^\d{8,14}$/.test(o.ean as string)) return null;
  if (!isText(o.url, MAX_URL)) return null;

  let url: URL;
  try {
    url = new URL(o.url);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (adapterFor(url)?.site !== o.site) return null;

  return p as ProductData;
}

export function validateRequest(msg: unknown): Request | null {
  if (!msg || typeof msg !== 'object') return null;
  const m = msg as Record<string, unknown>;
  switch (m.type) {
    case 'visit': {
      const product = validateProduct(m.product);
      return product ? { type: 'visit', product } : null;
    }
    case 'list-products':
      return { type: 'list-products' };
    case 'get-history':
    case 'delete-product':
      return isKey(m.key) ? { type: m.type, key: m.key } : null;
    case 'set-target':
      if (!isKey(m.key)) return null;
      if (m.targetPriceCents !== null && !isPrice(m.targetPriceCents)) return null;
      return { type: 'set-target', key: m.key, targetPriceCents: m.targetPriceCents as number | null };
    default:
      return null;
  }
}

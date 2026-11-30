import { parsePrice } from './price';
import type { Cents } from './types';

/** Champs qu'on sait tirer d'un nœud schema.org/Product. */
export interface JsonLdProduct {
  name: string | null;
  priceCents: Cents | null;
  strikePriceCents: Cents | null;
  sku: string | null;
  ean: string | null;
  currency: string | null;
}

type Json = unknown;

/** Lit tous les blocs <script type="application/ld+json"> et renvoie le premier Product exploitable. */
export function extractJsonLdProduct(doc: Document): JsonLdProduct | null {
  const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
  for (const script of Array.from(scripts)) {
    const data = safeParse(script.textContent ?? '');
    if (data === undefined) continue;
    for (const node of walk(data)) {
      if (isType(node, 'Product') || isType(node, 'ProductGroup')) {
        const product = readProduct(node as Record<string, Json>);
        if (product.priceCents !== null || product.name) return product;
      }
    }
  }
  return null;
}

function safeParse(text: string): Json | undefined {
  try {
    return JSON.parse(text);
  } catch {
    // Certains sites laissent des retours à la ligne bruts ou des virgules finales.
    try {
      return JSON.parse(text.replace(/[\n\r\t]/g, ' ').replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return undefined;
    }
  }
}

/**
 * Parcourt les nœuds « de premier niveau » : racine, tableaux, @graph et mainEntity.
 * On ne descend volontairement pas dans les autres propriétés : un Product imbriqué
 * dans une ItemList (page catégorie) ne doit pas faire passer la page pour une fiche.
 */
function* walk(node: Json, depth = 0): Generator<Json> {
  if (depth > 6 || node === null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) yield* walk(item, depth + 1);
    return;
  }
  yield node;
  const obj = node as Record<string, Json>;
  if (obj['@graph']) yield* walk(obj['@graph'], depth + 1);
  if (obj.mainEntity) yield* walk(obj.mainEntity, depth + 1);
}

function isType(node: Json, type: string): boolean {
  if (!node || typeof node !== 'object') return false;
  const t = (node as Record<string, Json>)['@type'];
  const matches = (v: Json) => typeof v === 'string' && v.replace(/^.*[/#:]/, '') === type;
  return Array.isArray(t) ? t.some(matches) : matches(t);
}

function str(v: Json): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number') return String(v);
  return null;
}

function readProduct(node: Record<string, Json>): JsonLdProduct {
  const offers = collectOffers(node);
  let priceCents: Cents | null = null;
  let strikePriceCents: Cents | null = null;
  let currency: string | null = null;

  for (const offer of offers) {
    const p = readOfferPrice(offer);
    // Première offre = offre principale vendue par le site. On ne prend pas la moins
    // chère : ce serait souvent une offre marketplace d'occasion.
    if (p.price !== null) {
      priceCents = p.price;
      strikePriceCents = p.strike;
      currency = p.currency;
      break;
    }
  }
  if (strikePriceCents !== null && priceCents !== null && strikePriceCents <= priceCents) {
    strikePriceCents = null;
  }

  const ean =
    str(node.gtin13) ?? str(node.gtin) ?? str(node.ean) ?? str(node.gtin14) ?? str(node.gtin12) ?? str(node.gtin8);

  return {
    name: str(node.name),
    priceCents,
    strikePriceCents,
    sku: str(node.sku) ?? str(node.productID) ?? str(node.mpn),
    ean: ean && /^\d{8,14}$/.test(ean) ? ean : null,
    currency,
  };
}

function collectOffers(node: Record<string, Json>): Record<string, Json>[] {
  const out: Record<string, Json>[] = [];
  const add = (v: Json) => {
    if (Array.isArray(v)) v.forEach(add);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, Json>;
      out.push(o);
      if (o.offers) add(o.offers); // AggregateOffer contenant des Offer
    }
  };
  add(node.offers);
  return out;
}

function readOfferPrice(offer: Record<string, Json>): {
  price: Cents | null;
  strike: Cents | null;
  currency: string | null;
} {
  let price = parsePrice(offer.price) ?? parsePrice(offer.lowPrice);
  let strike: Cents | null = null;
  const currency = str(offer.priceCurrency);

  // schema.org : priceSpecification peut porter le prix barré (StrikethroughPrice / ListPrice).
  const specs = offer.priceSpecification;
  for (const spec of Array.isArray(specs) ? specs : specs ? [specs] : []) {
    if (!spec || typeof spec !== 'object') continue;
    const s = spec as Record<string, Json>;
    const priceType = str(s.priceType) ?? '';
    const value = parsePrice(s.price);
    if (value === null) continue;
    if (/Strikethrough|ListPrice|MSRP|SRP/i.test(priceType)) strike = value;
    else if (price === null) price = value;
  }
  return { price, strike, currency };
}

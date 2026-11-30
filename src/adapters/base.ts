import { extractJsonLdProduct } from '../core/jsonld';
import { parsePrice } from '../core/price';
import type { Cents, ExtractionSource, ProductData, SiteId } from '../core/types';
import type { SiteAdapter, SiteSelectors } from './types';

/** Texte d'un élément, ou son attribut content / data-price s'il en a un (microdonnées). */
function valueOf(el: Element): string {
  return (
    el.getAttribute('content') ??
    el.getAttribute('data-price') ??
    el.getAttribute('data-ean') ??
    el.textContent ??
    ''
  ).trim();
}

export function firstText(doc: Document, selectors: string[]): string | null {
  for (const sel of selectors) {
    for (const el of Array.from(doc.querySelectorAll(sel))) {
      const v = valueOf(el).replace(/\s+/g, ' ').trim();
      if (v) return v;
    }
  }
  return null;
}

export function firstPrice(doc: Document, selectors: string[]): Cents | null {
  for (const sel of selectors) {
    for (const el of Array.from(doc.querySelectorAll(sel))) {
      const p = parsePrice(valueOf(el));
      if (p !== null && p > 0) return p;
    }
  }
  return null;
}

/**
 * Construit un adaptateur : JSON-LD schema.org/Product d'abord, puis sélecteurs
 * du site pour chaque champ manquant.
 */
export function createAdapter(
  site: SiteId,
  hostRe: RegExp,
  selectors: SiteSelectors,
): SiteAdapter {
  const matchesUrl = (url: URL) => hostRe.test(url.hostname);

  return {
    site,
    matchesUrl,

    isProductPage(doc, url) {
      if (!matchesUrl(url)) return false;
      if (selectors.productMarkers.some((s) => doc.querySelector(s))) return true;
      return extractJsonLdProduct(doc)?.priceCents != null;
    },

    extract(doc, url): ProductData | null {
      if (!this.isProductPage(doc, url)) return null;
      const ld = extractJsonLdProduct(doc);

      const pick = <T>(fromLd: T | null | undefined, fallback: () => T | null) => {
        if (fromLd !== null && fromLd !== undefined) return { value: fromLd, source: 'jsonld' as ExtractionSource };
        const v = fallback();
        return v === null ? null : { value: v, source: 'selectors' as ExtractionSource };
      };

      const name = pick(ld?.name, () => firstText(doc, selectors.name));
      const price = pick(ld?.priceCents, () => firstPrice(doc, selectors.price));
      if (!name || !price) return null;

      let strike = pick(ld?.strikePriceCents, () => firstPrice(doc, selectors.strikePrice));
      // Un « prix barré » inférieur ou égal au prix actuel n'est pas une réduction.
      if (strike && strike.value <= price.value) strike = null;

      const eanRaw = ld?.ean ?? firstText(doc, selectors.ean);
      const ean = eanRaw && /^\d{8,14}$/.test(eanRaw.replace(/\s/g, '')) ? eanRaw.replace(/\s/g, '') : null;

      return {
        site,
        name: name.value,
        priceCents: price.value,
        strikePriceCents: strike?.value ?? null,
        currency: 'EUR',
        sku: selectors.sku(doc, url) ?? ld?.sku ?? null,
        ean,
        url: canonicalUrl(doc, url),
        sources: { name: name.source, price: price.source, strikePrice: strike?.source ?? null },
      };
    },
  };
}

/** URL canonique sans paramètres de suivi. */
function canonicalUrl(doc: Document, url: URL): string {
  const href = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
  try {
    const u = new URL(href ?? url.href, url.href);
    u.search = '';
    u.hash = '';
    return u.href;
  } catch {
    return url.origin + url.pathname;
  }
}

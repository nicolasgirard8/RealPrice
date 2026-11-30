import type { ProductData, SiteId } from '../core/types';

export interface SiteAdapter {
  site: SiteId;
  /** L'URL appartient-elle au site ? */
  matchesUrl(url: URL): boolean;
  /** La page est-elle une fiche produit (et non une liste, le panier, etc.) ? */
  isProductPage(doc: Document, url: URL): boolean;
  /** Extrait les données ; null si le nom ou le prix sont introuvables. */
  extract(doc: Document, url: URL): ProductData | null;
}

/** Sélecteurs CSS propres à un site, essayés dans l'ordre (secours du JSON-LD). */
export interface SiteSelectors {
  /** Présence de l'un d'eux ⇒ fiche produit. */
  productMarkers: string[];
  name: string[];
  price: string[];
  strikePrice: string[];
  /** Élément portant l'EAN (attribut content / data-ean ou texte). */
  ean: string[];
  /** Identifiant interne du site, à partir de la page ou de l'URL. */
  sku: (doc: Document, url: URL) => string | null;
}

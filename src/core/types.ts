/** Montants toujours exprimés en centimes entiers pour éviter les erreurs d'arrondi. */
export type Cents = number;

export type SiteId = 'amazon' | 'fnac' | 'darty' | 'cdiscount' | 'boulanger' | 'zalando';

/** D'où vient chaque donnée extraite (utile pour le diagnostic et les tests). */
export type ExtractionSource = 'jsonld' | 'selectors';

/** Données extraites d'une fiche produit. */
export interface ProductData {
  site: SiteId;
  name: string;
  priceCents: Cents;
  /** Prix barré affiché par le site (prix de référence de la réduction), s'il existe. */
  strikePriceCents: Cents | null;
  currency: 'EUR';
  sku: string | null;
  ean: string | null;
  url: string;
  sources: {
    name: ExtractionSource;
    price: ExtractionSource;
    strikePrice: ExtractionSource | null;
  };
}

/** Un relevé de prix enregistré lors d'une visite. */
export interface Observation {
  /** Horodatage (ms depuis l'époque). */
  ts: number;
  priceCents: Cents;
  strikePriceCents: Cents | null;
}

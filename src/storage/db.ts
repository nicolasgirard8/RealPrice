import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DAY_MS, dayKey } from '../core/stats';
import type { Cents, Observation, ProductData, SiteId } from '../core/types';

/** Durée de conservation des relevés : le graphique remonte à 365 jours, on garde une marge. */
export const RETENTION_DAYS = 400;

export interface StoredProduct {
  /** Identifiant stable : site + SKU, à défaut EAN, à défaut URL canonique. */
  key: string;
  site: SiteId;
  name: string;
  url: string;
  sku: string | null;
  ean: string | null;
  firstSeen: number;
  lastSeen: number;
  lastPriceCents: Cents;
  lastStrikePriceCents: Cents | null;
  /** Prix cible choisi par l'utilisateur dans la popup. */
  targetPriceCents: Cents | null;
}

export interface StoredObservation extends Observation {
  productKey: string;
  /** Jour local « AAAA-MM-JJ » : un seul relevé par produit et par jour. */
  day: string;
}

interface VraiPrixDB extends DBSchema {
  products: { key: string; value: StoredProduct; indexes: { byLastSeen: number } };
  observations: { key: [string, string]; value: StoredObservation };
}

export const DB_NAME = 'vraiprix';
const DB_VERSION = 1;

export type Database = IDBPDatabase<VraiPrixDB>;

export function openDatabase(name = DB_NAME): Promise<Database> {
  return openDB<VraiPrixDB>(name, DB_VERSION, {
    upgrade(db) {
      const products = db.createObjectStore('products', { keyPath: 'key' });
      products.createIndex('byLastSeen', 'lastSeen');
      // Clé composée [produit, jour] : l'unicité « un relevé par jour » est garantie par la base.
      db.createObjectStore('observations', { keyPath: ['productKey', 'day'] });
    },
  });
}

export function productKey(p: Pick<ProductData, 'site' | 'sku' | 'ean' | 'url'>): string {
  if (p.sku) return `${p.site}:${p.sku}`;
  if (p.ean) return `${p.site}:ean:${p.ean}`;
  return `${p.site}:url:${p.url}`;
}

/** Toutes les clés d'observation d'un produit (le jour est une chaîne « AAAA-MM-JJ »). */
const productRange = (key: string, fromDay = '', toDay = '￿') => IDBKeyRange.bound([key, fromDay], [key, toDay]);

const toObservation = ({ ts, priceCents, strikePriceCents }: StoredObservation): Observation => ({
  ts,
  priceCents,
  strikePriceCents,
});

export class PriceStore {
  constructor(private readonly db: Database) {}

  /**
   * Enregistre la visite d'une fiche (relevé du jour, remplacé s'il existe déjà)
   * et renvoie l'historique complet, en une seule transaction.
   */
  async recordVisit(data: ProductData, now: number): Promise<{ product: StoredProduct; history: Observation[] }> {
    const key = productKey(data);
    const tx = this.db.transaction(['products', 'observations'], 'readwrite');
    const products = tx.objectStore('products');
    const observations = tx.objectStore('observations');

    const existing = await products.get(key);
    const product: StoredProduct = {
      key,
      site: data.site,
      name: data.name,
      url: data.url,
      sku: data.sku,
      ean: data.ean ?? existing?.ean ?? null,
      firstSeen: existing?.firstSeen ?? now,
      lastSeen: now,
      lastPriceCents: data.priceCents,
      lastStrikePriceCents: data.strikePriceCents,
      targetPriceCents: existing?.targetPriceCents ?? null,
    };
    await products.put(product);
    await observations.put({
      productKey: key,
      day: dayKey(now),
      ts: now,
      priceCents: data.priceCents,
      strikePriceCents: data.strikePriceCents,
    });

    // Purge des relevés trop anciens pour ce produit.
    const oldestKept = dayKey(now - RETENTION_DAYS * DAY_MS);
    await observations.delete(IDBKeyRange.bound([key, ''], [key, oldestKept], false, true));

    const history = (await observations.getAll(productRange(key))).map(toObservation);
    await tx.done;
    return { product, history };
  }

  async getHistory(key: string): Promise<Observation[]> {
    return (await this.db.getAll('observations', productRange(key))).map(toObservation);
  }

  async getProduct(key: string): Promise<StoredProduct | undefined> {
    return this.db.get('products', key);
  }

  /** Produits suivis, du plus récemment consulté au plus ancien. */
  async listProducts(): Promise<StoredProduct[]> {
    return (await this.db.getAllFromIndex('products', 'byLastSeen')).reverse();
  }

  async setTargetPrice(key: string, targetPriceCents: Cents | null): Promise<StoredProduct | null> {
    const tx = this.db.transaction('products', 'readwrite');
    const product = await tx.store.get(key);
    if (!product) {
      await tx.done;
      return null;
    }
    const updated = { ...product, targetPriceCents };
    await tx.store.put(updated);
    await tx.done;
    return updated;
  }

  async deleteProduct(key: string): Promise<void> {
    const tx = this.db.transaction(['products', 'observations'], 'readwrite');
    await tx.objectStore('products').delete(key);
    await tx.objectStore('observations').delete(productRange(key));
    await tx.done;
  }
}

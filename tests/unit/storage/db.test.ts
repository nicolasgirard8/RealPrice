import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, PriceStore, productKey, RETENTION_DAYS } from '../../../src/storage/db';
import { sampleProduct } from '../helpers';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-30T12:00:00+01:00').getTime();

let store: PriceStore;
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = new PriceStore(await openDatabase());
});

describe('productKey', () => {
  it('SKU, puis EAN, puis URL', () => {
    expect(productKey(sampleProduct())).toBe('fnac:17153216');
    expect(productKey(sampleProduct({ sku: null }))).toBe('fnac:ean:4548736132610');
    expect(productKey(sampleProduct({ sku: null, ean: null }))).toBe('fnac:url:https://www.fnac.com/a17153216/Casque');
  });
});

describe('PriceStore', () => {
  it('enregistre une visite et renvoie l’historique', async () => {
    const { product, history } = await store.recordVisit(sampleProduct(), NOW);
    expect(product).toMatchObject({ key: 'fnac:17153216', firstSeen: NOW, lastSeen: NOW, lastPriceCents: 27999, targetPriceCents: null });
    expect(history).toEqual([{ ts: NOW, priceCents: 27999, strikePriceCents: 34999 }]);
  });

  it('un seul relevé par jour : le dernier remplace le précédent', async () => {
    await store.recordVisit(sampleProduct({ priceCents: 30000 }), NOW - 3 * 60 * 60 * 1000);
    const { history } = await store.recordVisit(sampleProduct({ priceCents: 27999 }), NOW);
    expect(history).toHaveLength(1);
    expect(history[0]!.priceCents).toBe(27999);
  });

  it('historique trié par date sur plusieurs jours', async () => {
    for (const d of [10, 5, 2]) await store.recordVisit(sampleProduct({ priceCents: 30000 + d }), NOW - d * DAY);
    const { history } = await store.recordVisit(sampleProduct(), NOW);
    expect(history.map((o) => o.priceCents)).toEqual([30010, 30005, 30002, 27999]);
  });

  it('conserve firstSeen et le prix cible entre les visites', async () => {
    await store.recordVisit(sampleProduct(), NOW - 5 * DAY);
    await store.setTargetPrice('fnac:17153216', 25000);
    const { product } = await store.recordVisit(sampleProduct({ priceCents: 26000 }), NOW);
    expect(product).toMatchObject({ firstSeen: NOW - 5 * DAY, lastSeen: NOW, targetPriceCents: 25000, lastPriceCents: 26000 });
  });

  it('les historiques des produits sont séparés', async () => {
    await store.recordVisit(sampleProduct(), NOW);
    await store.recordVisit(sampleProduct({ sku: '999', priceCents: 100 }), NOW);
    expect(await store.getHistory('fnac:17153216')).toHaveLength(1);
    expect((await store.getHistory('fnac:999'))[0]!.priceCents).toBe(100);
  });

  it(`purge les relevés de plus de ${RETENTION_DAYS} jours`, async () => {
    await store.recordVisit(sampleProduct({ priceCents: 1 }), NOW - (RETENTION_DAYS + 5) * DAY);
    await store.recordVisit(sampleProduct({ priceCents: 2 }), NOW - (RETENTION_DAYS - 5) * DAY);
    const { history } = await store.recordVisit(sampleProduct(), NOW);
    expect(history.map((o) => o.priceCents)).toEqual([2, 27999]);
  });

  it('liste les produits du plus récent au plus ancien', async () => {
    await store.recordVisit(sampleProduct({ sku: 'a' }), NOW - 2 * DAY);
    await store.recordVisit(sampleProduct({ sku: 'b' }), NOW);
    await store.recordVisit(sampleProduct({ sku: 'c' }), NOW - DAY);
    expect((await store.listProducts()).map((p) => p.sku)).toEqual(['b', 'c', 'a']);
  });

  it('prix cible : définir, effacer, produit inconnu', async () => {
    await store.recordVisit(sampleProduct(), NOW);
    expect((await store.setTargetPrice('fnac:17153216', 25000))?.targetPriceCents).toBe(25000);
    expect((await store.setTargetPrice('fnac:17153216', null))?.targetPriceCents).toBeNull();
    expect(await store.setTargetPrice('fnac:inconnu', 100)).toBeNull();
  });

  it('supprime un produit et tous ses relevés', async () => {
    await store.recordVisit(sampleProduct(), NOW - DAY);
    await store.recordVisit(sampleProduct(), NOW);
    await store.recordVisit(sampleProduct({ sku: 'autre' }), NOW);
    await store.deleteProduct('fnac:17153216');
    expect(await store.getProduct('fnac:17153216')).toBeUndefined();
    expect(await store.getHistory('fnac:17153216')).toEqual([]);
    expect(await store.getHistory('fnac:autre')).toHaveLength(1);
  });
});

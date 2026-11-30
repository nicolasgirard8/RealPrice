import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleRequest } from '../../../src/messaging/handler';
import type { VisitResult } from '../../../src/messaging/protocol';
import { validateProduct } from '../../../src/messaging/validate';
import { openDatabase, PriceStore } from '../../../src/storage/db';
import { sampleProduct } from '../helpers';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-30T12:00:00+01:00').getTime();

let store: PriceStore;
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = new PriceStore(await openDatabase());
});

const visit = async (priceCents: number, at: number, strikePriceCents: number | null = null) => {
  const res = await handleRequest(store, { type: 'visit', product: sampleProduct({ priceCents, strikePriceCents }) }, at);
  if (!res.ok) throw new Error(res.error);
  return res.data as VisitResult;
};

describe('handleRequest', () => {
  it('première visite : pas assez de données', async () => {
    const r = await visit(27999, NOW, 34999);
    expect(r.verdict.status).toBe('donnees-insuffisantes');
    expect(r.history).toHaveLength(1);
  });

  it('visites successives : le verdict utilise l’historique stocké', async () => {
    for (const d of [40, 30, 20, 10]) await visit(30000, NOW - d * DAY);
    const r = await visit(25000, NOW, 30000);
    expect(r.verdict.status).toBe('vraie-promo');
    expect(r.verdict.rule30.status).toBe('conforme');
  });

  it('détecte un prix gonflé avant la promo', async () => {
    for (const d of [40, 30, 20]) await visit(30000, NOW - d * DAY);
    await visit(40000, NOW - 5 * DAY);
    const r = await visit(32000, NOW, 40000);
    expect(r.verdict.status).toBe('prix-gonfle');
    expect(r.verdict.rule30.status).toBe('non-conforme');
  });

  it('prix cible atteint', async () => {
    await visit(30000, NOW - DAY);
    await handleRequest(store, { type: 'set-target', key: 'fnac:17153216', targetPriceCents: 26000 });
    expect((await visit(27000, NOW)).targetReached).toBe(false);
    expect((await visit(26000, NOW)).targetReached).toBe(true);
  });

  it('popup : liste, historique, suppression', async () => {
    await visit(30000, NOW);
    const list = await handleRequest(store, { type: 'list-products' });
    expect(list.ok && (list.data as unknown[]).length).toBe(1);
    const hist = await handleRequest(store, { type: 'get-history', key: 'fnac:17153216' });
    expect(hist.ok && (hist.data as unknown[]).length).toBe(1);
    expect((await handleRequest(store, { type: 'delete-product', key: 'fnac:17153216' })).ok).toBe(true);
    const after = await handleRequest(store, { type: 'list-products' });
    expect(after.ok && after.data).toEqual([]);
  });

  it.each([
    [null],
    ['visit'],
    [{ type: 'inconnu' }],
    [{ type: 'visit' }],
    [{ type: 'set-target', key: 'fnac:1', targetPriceCents: -1 }],
    [{ type: 'set-target', key: 'fnac:1', targetPriceCents: 12.5 }],
    [{ type: 'get-history' }],
  ])('rejette une requête invalide : %j', async (msg) => {
    expect(await handleRequest(store, msg)).toEqual({ ok: false, error: 'Requête invalide' });
  });
});

describe('validateProduct', () => {
  it('accepte une fiche valide', () => {
    expect(validateProduct(sampleProduct())).not.toBeNull();
    expect(validateProduct(sampleProduct({ strikePriceCents: null, sku: null, ean: null }))).not.toBeNull();
  });

  it.each([
    ['prix nul', { priceCents: 0 }],
    ['prix non entier', { priceCents: 279.99 }],
    ['prix aberrant', { priceCents: 1e12 }],
    ['nom vide', { name: '' }],
    ['nom trop long', { name: 'x'.repeat(501) }],
    ['EAN invalide', { ean: 'abc' }],
    ['URL d’un autre site', { url: 'https://evil.example/a1/x' }],
    ['URL d’un autre site pris en charge', { url: 'https://www.darty.com/x.html' }],
    ['URL javascript:', { url: 'javascript:alert(1)' }],
    ['devise', { currency: 'USD' }],
  ] as const)('rejette : %s', (_label, over) => {
    expect(validateProduct(sampleProduct(over as never))).toBeNull();
  });
});

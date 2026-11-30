import { computeVerdict } from '../core/verdict';
import type { PriceStore } from '../storage/db';
import type { Request, Response, ResponseMap } from './protocol';
import { validateRequest } from './validate';

/**
 * Traite une requête du script de contenu ou de la popup.
 * Ne lève jamais d'exception : les erreurs sont renvoyées dans la réponse.
 */
export async function handleRequest(
  store: PriceStore,
  raw: unknown,
  now: number = Date.now(),
): Promise<Response<Request['type']>> {
  const req = validateRequest(raw);
  if (!req) return { ok: false, error: 'Requête invalide' };
  try {
    return { ok: true, data: await dispatch(store, req, now) };
  } catch (e) {
    console.error('[VraiPrix]', e);
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function dispatch(store: PriceStore, req: Request, now: number): Promise<ResponseMap[Request['type']]> {
  switch (req.type) {
    case 'visit': {
      const { product, history } = await store.recordVisit(req.product, now);
      const verdict = computeVerdict({
        current: { priceCents: req.product.priceCents, strikePriceCents: req.product.strikePriceCents },
        history,
        now,
      });
      const target = product.targetPriceCents;
      return { product, verdict, history, targetReached: target !== null && req.product.priceCents <= target };
    }
    case 'list-products':
      return store.listProducts();
    case 'get-history':
      return store.getHistory(req.key);
    case 'set-target':
      return store.setTargetPrice(req.key, req.targetPriceCents);
    case 'delete-product':
      await store.deleteProduct(req.key);
      return null;
  }
}

import type { Cents, Observation, ProductData } from '../core/types';
import type { Verdict } from '../core/verdict';
import type { StoredProduct } from '../storage/db';

export type Request =
  | { type: 'visit'; product: ProductData }
  | { type: 'list-products' }
  | { type: 'get-history'; key: string }
  | { type: 'set-target'; key: string; targetPriceCents: Cents | null }
  | { type: 'delete-product'; key: string };

export interface VisitResult {
  product: StoredProduct;
  verdict: Verdict;
  history: Observation[];
  /** Le prix actuel est-il au niveau du prix cible ? */
  targetReached: boolean;
}

export interface ResponseMap {
  visit: VisitResult;
  'list-products': StoredProduct[];
  'get-history': Observation[];
  'set-target': StoredProduct | null;
  'delete-product': null;
}

export type Response<T extends Request['type']> = { ok: true; data: ResponseMap[T] } | { ok: false; error: string };

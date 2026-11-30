import { dartyAdapter } from './darty';
import { fnacAdapter } from './fnac';
import type { SiteAdapter } from './types';

/** Adaptateurs disponibles. Amazon, Cdiscount, Boulanger et Zalando viendront ensuite. */
export const ADAPTERS: SiteAdapter[] = [fnacAdapter, dartyAdapter];

export function adapterFor(url: URL): SiteAdapter | null {
  return ADAPTERS.find((a) => a.matchesUrl(url)) ?? null;
}

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProductData } from '../../src/core/types';

export function loadFixture(site: string, name: string): Document {
  const html = readFileSync(resolve(__dirname, '../fixtures', site, name), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

export const sampleProduct = (over: Partial<ProductData> = {}): ProductData => ({
  site: 'fnac',
  name: 'Casque Sony WH-1000XM5',
  priceCents: 27999,
  strikePriceCents: 34999,
  currency: 'EUR',
  sku: '17153216',
  ean: '4548736132610',
  url: 'https://www.fnac.com/a17153216/Casque',
  sources: { name: 'jsonld', price: 'jsonld', strikePrice: 'selectors' },
  ...over,
});

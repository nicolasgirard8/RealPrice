import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadFixture(site: string, name: string): Document {
  const html = readFileSync(resolve(__dirname, '../fixtures', site, name), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

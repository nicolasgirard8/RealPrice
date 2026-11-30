import { describe, expect, it } from 'vitest';
import { fnacAdapter } from '../../../src/adapters/fnac';
import { loadFixture } from '../helpers';

const site = 'fnac';

describe('adaptateur Fnac', () => {
  it('fiche en promo : JSON-LD pour le prix, sélecteurs pour le prix barré', () => {
    const url = new URL('https://www.fnac.com/a17153216/Casque-sans-fil-Sony-WH-1000XM5-Noir?oref=abc#avis');
    const data = fnacAdapter.extract(loadFixture(site, 'promo-jsonld.html'), url);
    expect(data).toMatchObject({
      site: 'fnac',
      name: 'Casque sans fil Sony WH-1000XM5 à réduction de bruit Noir',
      priceCents: 27999,
      strikePriceCents: 34999,
      sku: '17153216',
      ean: '4548736132610',
      url: 'https://www.fnac.com/a17153216/Casque-sans-fil-Sony-WH-1000XM5-Noir',
      sources: { name: 'jsonld', price: 'jsonld', strikePrice: 'selectors' },
    });
  });

  it('@graph avec plusieurs offres : garde l’offre principale, pas l’occasion', () => {
    const url = new URL('https://www.fnac.com/a1234567/Le-Petit-Prince');
    const data = fnacAdapter.extract(loadFixture(site, 'sans-promo-graph.html'), url);
    expect(data).toMatchObject({
      name: 'Le Petit Prince - Poche',
      priceCents: 760,
      strikePriceCents: null,
      sku: '1234567',
      ean: '9782070612758',
    });
  });

  it('sans JSON-LD : tout vient des sélecteurs du site', () => {
    const url = new URL('https://www.fnac.com/mp20012345/PC-Portable-Asus');
    const data = fnacAdapter.extract(loadFixture(site, 'selecteurs-seuls.html'), url);
    expect(data).toMatchObject({
      name: 'PC Portable Asus Zenbook 14 OLED UX3405 14" Intel Core Ultra 7 16 Go RAM 1 To SSD',
      priceCents: 129999,
      strikePriceCents: 149999,
      sku: '20012345',
      ean: '4711387412345',
      sources: { name: 'selectors', price: 'selectors', strikePrice: 'selectors' },
    });
  });

  it('JSON-LD mal formé et prix barré dans priceSpecification', () => {
    const url = new URL('https://www.fnac.com/a16196000/Console-Nintendo-Switch-OLED');
    const data = fnacAdapter.extract(loadFixture(site, 'jsonld-mal-forme.html'), url);
    expect(data).toMatchObject({
      priceCents: 29999,
      strikePriceCents: 34999,
      ean: '0045496453435',
      sku: '16196000',
      sources: { price: 'jsonld', strikePrice: 'jsonld' },
    });
  });

  it('page catégorie : pas une fiche produit', () => {
    const url = new URL('https://www.fnac.com/Casques-audio/s12345');
    const doc = loadFixture(site, 'liste-categorie.html');
    expect(fnacAdapter.isProductPage(doc, url)).toBe(false);
    expect(fnacAdapter.extract(doc, url)).toBeNull();
  });

  it('ne s’applique qu’à fnac.com', () => {
    expect(fnacAdapter.matchesUrl(new URL('https://www.fnac.com/'))).toBe(true);
    expect(fnacAdapter.matchesUrl(new URL('https://www.fnac.com.evil.example/'))).toBe(false);
    expect(fnacAdapter.matchesUrl(new URL('https://www.darty.com/'))).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { dartyAdapter } from '../../../src/adapters/darty';
import { loadFixture } from '../helpers';

const site = 'darty';
const productUrl = new URL(
  'https://www.darty.com/nav/achat/gros_electromenager/lave-linge/lave-linge_hublot/bosch_wgg244z9fr.html?dartycid=sea',
);

describe('adaptateur Darty', () => {
  it('fiche en promo : JSON-LD + prix barré Darty', () => {
    const data = dartyAdapter.extract(loadFixture(site, 'promo-jsonld.html'), productUrl);
    expect(data).toMatchObject({
      site: 'darty',
      name: 'Lave-linge hublot Bosch WGG244Z9FR Série 6 - 9 kg',
      priceCents: 44999,
      strikePriceCents: 54999,
      sku: '4712345',
      ean: '4242005412345',
      url: 'https://www.darty.com/nav/achat/gros_electromenager/lave-linge/lave-linge_hublot/bosch_wgg244z9fr.html',
      sources: { price: 'jsonld', strikePrice: 'selectors' },
    });
  });

  it('AggregateOffer : prend lowPrice', () => {
    const data = dartyAdapter.extract(loadFixture(site, 'sans-promo-aggregate.html'), productUrl);
    expect(data).toMatchObject({
      priceCents: 69900,
      strikePriceCents: null,
      sku: '4398765',
      ean: '5025155071234',
    });
  });

  it('sans JSON-LD : prix « 1 049€99 », référence Darty et EAN en data-ean', () => {
    const data = dartyAdapter.extract(loadFixture(site, 'selecteurs-seuls.html'), productUrl);
    expect(data).toMatchObject({
      name: 'TV OLED LG OLED55C4 139 cm 4K UHD Smart TV',
      priceCents: 104999,
      strikePriceCents: 119900,
      sku: '4498761',
      ean: '8806091234567',
      sources: { name: 'selectors', price: 'selectors', strikePrice: 'selectors' },
    });
  });

  it('produit indisponible : fiche reconnue mais aucun prix à enregistrer', () => {
    const doc = loadFixture(site, 'indisponible.html');
    expect(dartyAdapter.isProductPage(doc, productUrl)).toBe(true);
    expect(dartyAdapter.extract(doc, productUrl)).toBeNull();
  });

  it('page catégorie avec vignettes : pas une fiche produit', () => {
    const doc = loadFixture(site, 'liste-categorie.html');
    const url = new URL('https://www.darty.com/nav/achat/gros_electromenager/lave-linge/lave-linge_hublot/index.html');
    expect(dartyAdapter.isProductPage(doc, url)).toBe(false);
  });
});

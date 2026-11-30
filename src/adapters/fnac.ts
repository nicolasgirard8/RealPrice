import { createAdapter, firstText } from './base';

/**
 * Fnac — fiches de la forme https://www.fnac.com/a17153216/Nom-du-produit
 * (« a » + identifiant produit, appelé « prid » sur le site).
 */
export const fnacAdapter = createAdapter('fnac', /(^|\.)fnac\.com$/, {
  productMarkers: ['.f-productPage', '.f-faPriceBox'],
  name: ['h1.f-productHeader-Title', '.f-productHeader__heading h1', 'h1[itemprop="name"]', 'h1'],
  price: [
    '.f-faPriceBox__price.userPrice',
    '.f-faPriceBox .userPrice',
    '.f-priceBox-price--reco',
    '[data-automation-id="product-price"]',
    '[itemprop="price"]',
  ],
  strikePrice: [
    '.f-faPriceBox__price.oldPrice',
    '.f-faPriceBox .oldPrice',
    '.f-priceBox-price--old',
    '[data-automation-id="product-old-price"]',
  ],
  ean: ['[itemprop="gtin13"]', '[data-ean]'],
  sku(doc, url) {
    const fromUrl = url.pathname.match(/^\/(?:[a-z]+\/)?a(\d{5,})(?:\/|$)/i)?.[1];
    if (fromUrl) return fromUrl;
    return doc.querySelector('[data-prid]')?.getAttribute('data-prid') ?? firstText(doc, ['[itemprop="sku"]']);
  },
});

import { createAdapter, firstText } from './base';

/**
 * Darty — l'identifiant produit est le « codic » (7 chiffres), présent dans les
 * attributs data-codic, le bloc « Réf. Darty » ou les URL de type /…/12345678.html.
 */
export const dartyAdapter = createAdapter('darty', /(^|\.)darty\.com$/, {
  productMarkers: ['#darty_product_base_info', '.product_head'],
  name: ['h1.product_head_title', '.product_head h1', 'h1[itemprop="name"]', 'h1'],
  price: [
    '.product_price .darty_prix',
    '.product-price__price',
    '[data-automation-id="product_price"]',
    '.darty_prix',
    '[itemprop="price"]',
  ],
  strikePrice: [
    '.product_price .darty_prix_barre',
    '.darty_prix_barre',
    '.product-price__old-price',
    '[data-automation-id="product_old_price"]',
  ],
  ean: ['[itemprop="gtin13"]', '[data-ean]'],
  sku(doc) {
    const attr = doc.querySelector('[data-codic]')?.getAttribute('data-codic');
    if (attr && /^\d{5,}$/.test(attr)) return attr;
    const ref = firstText(doc, ['.product_ref', '.darty_ref']);
    return ref?.match(/(\d{5,})/)?.[1] ?? null;
  },
});

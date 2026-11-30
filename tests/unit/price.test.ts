import { describe, expect, it } from 'vitest';
import { formatPrice, parsePrice } from '../../src/core/price';

describe('parsePrice', () => {
  it.each([
    ['279,99 €', 27999],
    ['279,99 €', 27999],
    ['1 299,99 €', 129999],
    ['1 299,99 €', 129999],
    ['1.299,99€', 129999],
    ['279€99', 27999],
    ['1 299€99', 129999],
    ['449 € 99', 44999],
    ['29,9', 2990],
    ['699 €', 69900],
    ['1 199 €', 119900],
    ['1.299', 129900],
    ['1299.99', 129999],
    ['1,299.99', 129999],
    ['Prix : 12,50 € TTC', 1250],
    ['0,99 €', 99],
  ])('« %s » → %i centimes', (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });

  it('accepte les nombres JSON-LD', () => {
    expect(parsePrice(7.6)).toBe(760);
    expect(parsePrice(299.99)).toBe(29999);
    expect(parsePrice(0.1 + 0.2)).toBe(30);
  });

  it.each([[''], ['Indisponible'], [null], [undefined], [-5], [Number.NaN], [{}]])(
    'renvoie null pour %p',
    (input) => {
      expect(parsePrice(input)).toBeNull();
    },
  );
});

describe('formatPrice', () => {
  it('formate à la française', () => {
    expect(formatPrice(129999).replace(/\s/g, ' ')).toBe('1 299,99 €');
  });
});

import { describe, expect, it } from 'vitest';
import { directionsUrl, telUrl } from './ride-steps';

describe('ride links', () => {
  it('builds a Google Maps directions link', () => {
    expect(directionsUrl(55.6295, 12.6493)).toBe('https://www.google.com/maps/dir/?api=1&destination=55.629500,12.649300');
  });

  it('builds a phone link without spaces', () => {
    expect(telUrl('+45 12 34 56 78')).toBe('tel:+4512345678');
    expect(telUrl('(+45) 12-34-56-78')).toBe('tel:+4512345678');
  });
});

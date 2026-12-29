import { describe, expect, it } from 'vitest';
import { parseRoute } from './route-rules';

const ID = '3f2a1c9e-5b7d-4e8f-9a0b-1c2d3e4f5a6b';

describe('parseRoute', () => {
  it('knows the four screens', () => {
    expect(parseRoute('/')).toEqual({ name: 'home' });
    expect(parseRoute(`/offers/${ID}`)).toEqual({ name: 'offer', id: ID });
    expect(parseRoute(`/rides/${ID}/`)).toEqual({ name: 'ride', id: ID });
    expect(parseRoute('/history')).toEqual({ name: 'history' });
  });

  it('sends anything else home', () => {
    expect(parseRoute('/offers/not-an-id')).toEqual({ name: 'home' });
    expect(parseRoute('/admin')).toEqual({ name: 'home' });
  });
});

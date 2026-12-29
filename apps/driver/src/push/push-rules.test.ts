import { describe, expect, it } from 'vitest';
import { base64UrlToBytes, pushState } from './push-rules';

describe('base64UrlToBytes', () => {
  it('decodes base64url without padding', () => {
    expect(Array.from(base64UrlToBytes('AQID_-8'))).toEqual([1, 2, 3, 255, 239]);
    expect(base64UrlToBytes('BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U').length).toBe(65);
  });
});

describe('pushState', () => {
  const base = { hasPushApi: true, iphone: false, standalone: false, serverKey: true, permission: 'default' as const, subscribed: false };

  it('asks iPhone drivers to add the app to the home screen first', () => {
    expect(pushState({ ...base, iphone: true, hasPushApi: false })).toBe('install-first');
    expect(pushState({ ...base, iphone: true, standalone: true })).toBe('off');
  });

  it('knows when push is impossible or blocked', () => {
    expect(pushState({ ...base, hasPushApi: false })).toBe('unsupported');
    expect(pushState({ ...base, serverKey: false })).toBe('off-by-server');
    expect(pushState({ ...base, permission: 'denied' })).toBe('blocked');
  });

  it('is on only with permission and a saved subscription', () => {
    expect(pushState({ ...base, permission: 'granted', subscribed: false })).toBe('off');
    expect(pushState({ ...base, permission: 'granted', subscribed: true })).toBe('on');
  });
});

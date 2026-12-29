import { isPushEndpoint, pushMessage } from './push-rules';

describe('isPushEndpoint', () => {
  it('accepts the browsers’ push services', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc:APA91b')).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/QGx1')).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/gAAA')).toBe(true);
    expect(isPushEndpoint('https://wns2-db5p.notify.windows.com/w/?token=x')).toBe(true);
  });

  it('refuses anything else, so the worker never calls other URLs', () => {
    expect(isPushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false); // not https
    expect(isPushEndpoint('https://fcm.googleapis.com:8443/x')).toBe(false); // other port
    expect(isPushEndpoint('https://fcm.googleapis.com.evil.example/x')).toBe(false);
    expect(isPushEndpoint('https://evil.example/fcm.googleapis.com')).toBe(false);
    expect(isPushEndpoint('https://user@fcm.googleapis.com/x')).toBe(false);
    expect(isPushEndpoint('https://169.254.169.254/computeMetadata')).toBe(false);
    expect(isPushEndpoint('not a url')).toBe(false);
  });
});

describe('pushMessage', () => {
  it('never contains passenger details and opens the right screen', () => {
    const offer = pushMessage('ride-offer', { id: 'o-1', ttlSeconds: 90 });
    expect(offer).toEqual({ title: 'New ride available', body: 'Open the app to see the ride and accept it.', url: '/offers/o-1', tag: 'offer-o-1', ttlSeconds: 90 });
    expect(pushMessage('test').url).toBe('/');
  });
});

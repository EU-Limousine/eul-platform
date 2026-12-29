/**
 * The driver app has four screens, so a tiny path router is enough (no router library):
 * "/", "/offers/<id>", "/rides/<id>", "/history". nginx serves index.html for every path.
 */
export type Route = { name: 'home' } | { name: 'offer'; id: string } | { name: 'ride'; id: string } | { name: 'history' };

const UUID = '[0-9a-f-]{36}';

export function parseRoute(path: string): Route {
  const offer = new RegExp(`^/offers/(${UUID})/?$`, 'i').exec(path);
  if (offer?.[1]) return { name: 'offer', id: offer[1] };
  const ride = new RegExp(`^/rides/(${UUID})/?$`, 'i').exec(path);
  if (ride?.[1]) return { name: 'ride', id: ride[1] };
  if (/^\/history\/?$/.test(path)) return { name: 'history' };
  return { name: 'home' };
}

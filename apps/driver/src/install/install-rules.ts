/** Which "add to home screen" help to show (docs/driver-app.md). Pure, so it can be tested. */
export type InstallHelp = 'installed' | 'android-prompt' | 'android-menu' | 'iphone-safari' | 'iphone-other-browser' | 'desktop';

export function installHelp(env: { userAgent: string; standalone: boolean; hasPrompt: boolean }): InstallHelp {
  if (env.standalone) return 'installed';
  const ua = env.userAgent;
  const iphone = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua));
  if (iphone) {
    // On iPhone only Safari can add a web app to the home screen (and receive push).
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua);
    return otherBrowser ? 'iphone-other-browser' : 'iphone-safari';
  }
  if (/Android/i.test(ua)) return env.hasPrompt ? 'android-prompt' : 'android-menu';
  return 'desktop';
}

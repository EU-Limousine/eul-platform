import { describe, expect, it } from 'vitest';
import { installHelp } from './install-rules';

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

describe('installHelp', () => {
  it('shows nothing once the app runs from the home screen', () => {
    expect(installHelp({ userAgent: ANDROID_CHROME, standalone: true, hasPrompt: false })).toBe('installed');
  });

  it('uses the install button on Android when the browser offers it, the menu otherwise', () => {
    expect(installHelp({ userAgent: ANDROID_CHROME, standalone: false, hasPrompt: true })).toBe('android-prompt');
    expect(installHelp({ userAgent: ANDROID_CHROME, standalone: false, hasPrompt: false })).toBe('android-menu');
  });

  it('sends iPhone drivers to Safari', () => {
    expect(installHelp({ userAgent: IPHONE_SAFARI, standalone: false, hasPrompt: false })).toBe('iphone-safari');
    expect(installHelp({ userAgent: IPHONE_CHROME, standalone: false, hasPrompt: false })).toBe('iphone-other-browser');
  });

  it('treats a computer as desktop', () => {
    expect(installHelp({ userAgent: DESKTOP, standalone: false, hasPrompt: false })).toBe('desktop');
  });
});

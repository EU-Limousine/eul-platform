import { PortalApiError } from './portal-api';

/** API error → text for the visitor (never the raw backend message). */
export function errorText(error: unknown, t: (key: string) => string): string {
  if (error instanceof PortalApiError) {
    if (error.code === 'INVALID_CREDENTIALS') return t('login.invalid');
    if (error.code === 'LINK_INVALID') return t('setPassword.linkInvalid');
    if (error.status === 429) return t('errors.rateLimited');
  }
  return t('errors.generic');
}

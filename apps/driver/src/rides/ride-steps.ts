/** Trip steps as the driver sees them. The names are the API's booking statuses (CLAUDE.md 4.1). */
export type RideStatus = 'ASSIGNED' | 'DRIVER_EN_ROUTE' | 'ARRIVED' | 'IN_JOURNEY' | 'COMPLETED' | string;

/** i18n key for the button that records the next step. */
export const STEP_BUTTON: Record<string, string> = {
  DRIVER_EN_ROUTE: 'rides.step.enRoute',
  ARRIVED: 'rides.step.arrived',
  IN_JOURNEY: 'rides.step.onBoard',
  COMPLETED: 'rides.step.complete',
};

/** i18n key for where the ride is now. */
export const STATUS_LABEL: Record<string, string> = {
  ASSIGNED: 'rides.status.assigned',
  DRIVER_EN_ROUTE: 'rides.status.enRoute',
  ARRIVED: 'rides.status.arrived',
  IN_JOURNEY: 'rides.status.onBoard',
  COMPLETED: 'rides.status.completed',
};

/** Opens turn-by-turn navigation in Google Maps (app on Android, app or web on iPhone). */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** "+45 12 34 56 78" → "tel:+4512345678" */
export function telUrl(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

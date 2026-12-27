import type { MouseEvent } from 'react';

/**
 * Opens the browser's date or time picker when the field is clicked anywhere, not only on its small
 * icon. showPicker() is missing in older browsers and throws in a few cases (e.g. inside a cross-origin
 * frame); then the field simply behaves as before.
 */
export function openPicker(event: MouseEvent<HTMLInputElement>): void {
  try {
    event.currentTarget.showPicker?.();
  } catch {
    // keep the browser's default behaviour
  }
}

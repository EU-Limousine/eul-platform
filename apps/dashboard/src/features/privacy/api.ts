/** Privacy feature ↔ API (Orval-generated hooks; run `npm run api:generate` after API changes). */
import { usePrivacyErase, usePrivacyExport } from '@eul/api-client';

/** No optimistic updates: erasure is irreversible, the screen waits for the API. */
export const useExportData = () => usePrivacyExport();
export const useEraseData = () => usePrivacyErase();

/** Saves the export as a JSON file the admin can send to the customer. */
export function downloadJson(data: unknown, fileName: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

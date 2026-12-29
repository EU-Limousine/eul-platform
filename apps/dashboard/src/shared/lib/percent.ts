/** 2000 basis points → "20 %". Display only. */
export function formatPercent(bps: number): string {
  return `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(bps / 100)} %`;
}

/** Basis points → the text in a % input ("12.5"). */
export function bpsToInput(bps: number): string {
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2, useGrouping: false }).format(bps / 100);
}

/** "12.5" or "12,5" → 1250 basis points (0–100, up to two decimals). Empty or invalid → null. String maths only. */
export function parsePercent(input: string): number | null {
  let s = input.trim().replace(/\s|%/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const [whole = '0', fraction = ''] = s.split('.');
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return bps <= 10_000 ? bps : null;
}

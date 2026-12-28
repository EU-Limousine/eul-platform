/** "3,812 / 4,000" under a long text field, shown once 80 % of the limit is used. */
export function CharCount({ value, max }: { value: string; max: number }) {
  if (value.length < max * 0.8) return null;
  const n = new Intl.NumberFormat();
  return (
    <p aria-live="polite" className={`mt-1 text-right text-xs tabular-nums ${value.length >= max ? 'text-danger' : 'text-text-muted'}`}>
      {n.format(value.length)} / {n.format(max)}
    </p>
  );
}

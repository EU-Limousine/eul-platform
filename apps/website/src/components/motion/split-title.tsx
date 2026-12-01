import type { CSSProperties } from 'react';

/**
 * Heading whose words rise one after another inside a <Reveal>. Screen readers read the full
 * text once (sr-only); the animated words are hidden from them.
 */
export function SplitTitle({
  text,
  as: Tag = 'h2',
  className = '',
  id,
  delayMs = 0,
}: {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  id?: string;
  delayMs?: number;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <Tag id={id} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <span key={`${w}-${i}`} className="split-word">
            <span style={{ '--i': i, '--d': `${delayMs}ms` } as CSSProperties}>{w}</span>{' '}
          </span>
        ))}
      </span>
    </Tag>
  );
}

import type { CSSProperties } from 'react';

/**
 * Heading whose words rise one after another inside a <Reveal>. The heading is named by
 * aria-label (read once by screen readers); its text content stays the plain title.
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
    <Tag id={id} className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={`${w}-${i}`} aria-hidden="true">
          <span className="split-word">
            <span style={{ '--i': i, '--d': `${delayMs}ms` } as CSSProperties}>{w}</span>
          </span>
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  );
}

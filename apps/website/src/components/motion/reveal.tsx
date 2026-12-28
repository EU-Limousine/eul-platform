'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/**
 * Marks its wrapper with data-in once it scrolls into view; CSS animates children with
 * `.rv` (fade and rise), `.rv-clip` (photo opens from the bottom) and split titles.
 * Content is only hidden while JavaScript runs (html.js), so it never disappears without it.
 */
export function Reveal({
  children,
  className = '',
  as: Tag = 'div',
  style,
  id,
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'ul' | 'ol' | 'article' | 'li';
  style?: CSSProperties;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.dataset.in = '';
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          el.dataset.in = '';
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    // Wait for the page loader / transition curtain before the first screen plays.
    const delay = document.documentElement.classList.contains('is-loading') ? 1800 : 60;
    const t = window.setTimeout(() => io.observe(el), delay);
    return () => {
      window.clearTimeout(t);
      io.disconnect();
    };
  }, []);
  return (
    <Tag ref={ref as never} data-reveal="" className={className} style={style} id={id}>
      {children}
    </Tag>
  );
}

'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Wraps a list whose items carry data-preview="<image url>": hovering an item shows that photo
 * next to the cursor, following it with a little lag. Mouse only; nothing for touch or reduced motion.
 */
export function CursorPreview({ children, className = '' }: { children: ReactNode; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = wrap.current;
    const el = card.current;
    if (!root || !el) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let x = 0;
    let y = 0;
    let cx = 0;
    let cy = 0;
    let raf = 0;
    const loop = () => {
      cx += (x - cx) * 0.14;
      cy += (y - cy) * 0.14;
      el.style.transform = `translate(${cx + 24}px, ${cy - 110}px) rotate(${(x - cx) * 0.03}deg)`;
      raf = requestAnimationFrame(loop);
    };
    const enter = (e: MouseEvent) => {
      const item = (e.target as Element).closest<HTMLElement>('[data-preview]');
      if (!item) return;
      el.style.backgroundImage = item.dataset.preview ? `url("${item.dataset.preview}")` : '';
      x = cx = e.clientX;
      y = cy = e.clientY;
      el.classList.add('is-on');
      cancelAnimationFrame(raf);
      loop();
    };
    const move = (e: MouseEvent) => {
      x = e.clientX;
      y = e.clientY;
    };
    const leave = () => {
      el.classList.remove('is-on');
      window.setTimeout(() => cancelAnimationFrame(raf), 300);
    };
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-preview]'));
    items.forEach((i) => {
      i.addEventListener('mouseenter', enter);
      i.addEventListener('mousemove', move);
      i.addEventListener('mouseleave', leave);
    });
    return () => {
      cancelAnimationFrame(raf);
      items.forEach((i) => {
        i.removeEventListener('mouseenter', enter);
        i.removeEventListener('mousemove', move);
        i.removeEventListener('mouseleave', leave);
      });
    };
  }, []);

  return (
    <div ref={wrap} className={className}>
      {children}
      <div ref={card} className="cursor-preview" aria-hidden="true" />
    </div>
  );
}

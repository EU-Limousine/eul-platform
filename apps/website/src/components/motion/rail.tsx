'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Horizontal rail of cards: drag with the mouse, swipe on touch, or use the arrow buttons.
 * Keyboard users scroll it with the arrow keys once it has focus.
 */
export function Rail({ children, label, prevLabel, nextLabel, head }: { children: ReactNode; label: string; prevLabel: string; nextLabel: string; head?: ReactNode }) {
  const rail = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const update = () => {
      setAtStart(el.scrollLeft < 4);
      setAtEnd(el.scrollLeft + el.clientWidth > el.scrollWidth - 4);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    let down = false;
    let moved = false;
    let sx = 0;
    let sl = 0;
    const pd = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      down = true;
      moved = false;
      sx = e.clientX;
      sl = el.scrollLeft;
    };
    const pm = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 4) {
        moved = true;
        el.classList.add('is-dragging');
      }
      el.scrollLeft = sl - dx;
    };
    const pu = () => {
      down = false;
      el.classList.remove('is-dragging');
    };
    const click = (e: MouseEvent) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    };
    el.addEventListener('pointerdown', pd);
    window.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      el.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
      el.removeEventListener('click', click, true);
    };
  }, []);

  const step = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 320;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * (w + 24), behavior: smooth ? 'smooth' : 'auto' });
  };

  const btn = 'grid size-12 place-items-center rounded-full border border-border transition hover:border-site-dark hover:bg-site-dark hover:text-site-on-dark disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-current';
  return (
    <div>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        {head}
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={() => step(-1)} disabled={atStart} aria-label={prevLabel}>
            <ArrowLeft size={16} aria-hidden />
          </button>
          <button type="button" className={btn} onClick={() => step(1)} disabled={atEnd} aria-label={nextLabel}>
            <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </div>
      <ul ref={rail} className="rail" tabIndex={0} aria-label={label}>
        {children}
      </ul>
    </div>
  );
}

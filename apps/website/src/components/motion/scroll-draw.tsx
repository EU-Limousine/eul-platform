'use client';

import { useEffect, useRef } from 'react';

/**
 * An SVG path that draws itself as its section scrolls through the screen (the route line).
 * Render inside an <svg>; `boxSelector` picks the element whose position drives the drawing.
 */
export function ScrollDrawPath({ d, className = 'route-path', boxSelector = '[data-draw-box]' }: { d: string; className?: string; boxSelector?: string }) {
  const ref = useRef<SVGPathElement>(null);
  useEffect(() => {
    const p = ref.current;
    if (!p) return;
    const len = p.getTotalLength();
    p.style.strokeDasharray = `${len}`;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      p.style.strokeDashoffset = '0';
      return;
    }
    const box = (p.closest(boxSelector) as Element | null) ?? p.ownerSVGElement ?? p;
    const draw = () => {
      const r = box.getBoundingClientRect();
      const vh = window.innerHeight;
      const prog = Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (r.height + vh * 0.45)));
      p.style.strokeDashoffset = `${len * (1 - prog)}`;
    };
    draw();
    window.addEventListener('scroll', draw, { passive: true });
    window.addEventListener('resize', draw);
    return () => {
      window.removeEventListener('scroll', draw);
      window.removeEventListener('resize', draw);
    };
  }, [boxSelector]);
  return <path ref={ref} d={d} className={className} />;
}

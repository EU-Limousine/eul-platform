'use client';

import { useEffect, useRef } from 'react';

/**
 * The page scrollbar as a road with a limo on it (desktop with a mouse only; touch keeps the
 * native bar). Drag the limo or click the road to scroll. Purely visual for assistive tech:
 * keyboard, wheel and touch scrolling are unchanged.
 */
export function ScrollCar() {
  const road = useRef<HTMLDivElement>(null);
  const car = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const roadEl = road.current;
    const carEl = car.current;
    if (!roadEl || !carEl || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const html = document.documentElement;
    html.classList.add('has-scroll-car');

    const max = () => document.documentElement.scrollHeight - window.innerHeight;
    const travel = () => roadEl.clientHeight - carEl.offsetHeight - 16;
    const place = () => {
      const m = max();
      roadEl.hidden = m < 40;
      carEl.style.transform = `translateY(${8 + (m > 0 ? window.scrollY / m : 0) * travel()}px)`;
    };
    place();
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    const ro = new ResizeObserver(place);
    ro.observe(document.body);

    let drag: { y: number; top: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { y: e.clientY, top: window.scrollY };
      carEl.setPointerCapture(e.pointerId);
      html.classList.add('is-dragging-car');
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (drag) window.scrollTo(0, drag.top + ((e.clientY - drag.y) / travel()) * max());
    };
    const up = () => {
      drag = null;
      html.classList.remove('is-dragging-car');
    };
    const jump = (e: PointerEvent) => {
      if (carEl.contains(e.target as Node)) return;
      const r = roadEl.getBoundingClientRect();
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: ((e.clientY - r.top - carEl.offsetHeight / 2) / travel()) * max(), behavior: smooth ? 'smooth' : 'auto' });
    };
    carEl.addEventListener('pointerdown', down);
    carEl.addEventListener('pointermove', move);
    carEl.addEventListener('pointerup', up);
    carEl.addEventListener('pointercancel', up);
    roadEl.addEventListener('pointerdown', jump);

    return () => {
      html.classList.remove('has-scroll-car');
      window.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      ro.disconnect();
      carEl.removeEventListener('pointerdown', down);
      carEl.removeEventListener('pointermove', move);
      carEl.removeEventListener('pointerup', up);
      carEl.removeEventListener('pointercancel', up);
      roadEl.removeEventListener('pointerdown', jump);
    };
  }, []);

  return (
    <div ref={road} className="eul-scroll-road" aria-hidden="true">
      <div ref={car} className="eul-scroll-car">
        <svg viewBox="-66 -22 132 44">
          <use href="#eul-limo" x="-66" y="-22" width="132" height="44" />
        </svg>
      </div>
    </div>
  );
}

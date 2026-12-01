'use client';

import { useEffect, useRef, useState } from 'react';
import { ROAD_PATH } from './limo';

const MIN_MS = 1700;

/**
 * First page of a visit only: the limo drives the road, then the screen lifts.
 * The inline script in the layout's <head> adds `is-loading` to <html> before the first paint
 * (only on a first visit, never for reduced motion or automated browsers), so the page never flashes.
 */
export function PageLoader({ label }: { label: string }) {
  const [state, setState] = useState<'off' | 'on' | 'leaving'>('off');
  const motion = useRef<SVGAnimateMotionElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains('is-loading')) return;
    setState('on');
    const started = Date.now();
    let timer: number | undefined;
    const finish = () => {
      timer = window.setTimeout(() => {
        html.classList.remove('is-loading');
        setState('leaving');
        timer = window.setTimeout(() => setState('off'), 800);
      }, Math.max(0, MIN_MS - (Date.now() - started)));
    };
    if (document.readyState === 'complete') finish();
    else window.addEventListener('load', finish, { once: true });
    return () => {
      window.removeEventListener('load', finish);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (state === 'on') motion.current?.beginElement();
  }, [state]);

  if (state === 'off') return null;
  return (
    <div className={`eul-loader ${state === 'leaving' ? 'is-leaving' : ''}`} role="status" aria-label={label}>
      <svg viewBox="0 0 600 200" className="eul-road-svg" aria-hidden="true">
        <path className="eul-road" d={ROAD_PATH} />
        <path className="eul-road-line" pathLength={1} d={ROAD_PATH} />
        <circle className="eul-route-pick" cx="40" cy="150" r="7" />
        <circle className="eul-route-drop" cx="560" cy="70" r="7" />
        <use href="#eul-limo" width="126" height="42" x="-63" y="-21">
          <animateMotion
            ref={motion}
            dur="1.5s"
            begin="indefinite"
            fill="freeze"
            rotate="auto"
            keyPoints="0;1"
            keyTimes="0;1"
            calcMode="spline"
            keySplines=".6 0 .3 1"
            path={ROAD_PATH}
          />
        </use>
      </svg>
      <span className="eul-loader-name">EU Limousine</span>
    </div>
  );
}

/** Runs before the first paint. Kept tiny; removes itself after 4 s as a safety net. */
export const LOADER_HEAD_SCRIPT = `try{var d=document.documentElement;d.classList.add('js');if(!sessionStorage.getItem('eul-visited')&&!navigator.webdriver&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.classList.add('is-loading');setTimeout(function(){d.classList.remove('is-loading')},4000)}sessionStorage.setItem('eul-visited','1')}catch(e){}`;

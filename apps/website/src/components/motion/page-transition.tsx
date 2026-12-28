'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ROAD_PATH } from './limo';

const COVER_MS = 650;

/**
 * Page change: a dark curtain rises, the limo drives across it, then it lifts on the new page.
 * Catches clicks on internal links (next/link and plain <a>) and navigates with the router once
 * the curtain covers the screen. Skipped for reduced motion, new tabs, downloads, hash links,
 * links to the page you are on, and any link with data-no-transition.
 */
export function PageTransition() {
  const router = useRouter();
  const pathname = usePathname();
  const motion = useRef<SVGAnimateMotionElement>(null);
  const navigating = useRef(false);

  useEffect(() => {
    const html = document.documentElement;
    // Off for reduced motion, and for automated browsers so end-to-end tests stay fast and stable.
    const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.webdriver;

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce()) return;
      const a = (e.target as Element | null)?.closest('a');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-no-transition')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return; // same page (e.g. booking steps, filters)
      e.preventDefault();
      navigating.current = true;
      html.classList.remove('is-entering');
      html.classList.add('is-leaving');
      window.setTimeout(() => motion.current?.beginElement(), 160);
      window.setTimeout(() => router.push(url.pathname + url.search + url.hash), COVER_MS);
      // Safety net: never leave the curtain down if the navigation does not happen.
      window.setTimeout(() => html.classList.remove('is-leaving'), 5000);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [router]);

  // New page rendered: lift the curtain.
  useEffect(() => {
    if (!navigating.current) return;
    navigating.current = false;
    const html = document.documentElement;
    window.scrollTo(0, 0);
    html.classList.remove('is-leaving');
    html.classList.add('is-entering');
    const t = window.setTimeout(() => html.classList.remove('is-entering'), 800);
    return () => window.clearTimeout(t);
  }, [pathname]);

  return (
    <div className="eul-curtain" aria-hidden="true">
      <svg viewBox="0 0 600 200" className="eul-road-svg">
        <path className="eul-road" d={ROAD_PATH} />
        <path className="eul-road-line" pathLength={1} d={ROAD_PATH} />
        <use href="#eul-limo" width="100" height="34" x="-50" y="-17" className="eul-curtain-car">
          <animateMotion
            ref={motion}
            dur="0.7s"
            begin="indefinite"
            fill="freeze"
            rotate="auto"
            keyPoints="0;1"
            keyTimes="0;1"
            calcMode="spline"
            keySplines=".65 0 .35 1"
            path={ROAD_PATH}
          />
        </use>
      </svg>
    </div>
  );
}

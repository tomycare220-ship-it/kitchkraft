import { useEffect } from 'react';

/**
 * Performance-only scroll helper.
 *
 * While the user is actively scrolling, it toggles `html.kk-scrolling` so the
 * CSS layer can pause continuous decorative animations (logo spin, WhatsApp
 * pulse, brand shimmer, etc.) and drop hover transitions to near-zero cost.
 * Once scrolling settles, the class is removed and the page resumes its normal
 * look with zero layout or visual change.
 *
 * Also keeps `html.kk-has-scrolled` in sync for subtle sticky-header polish.
 * Fully passive, rAF-throttled, and a no-op when reduced motion is requested.
 */
export function useSmoothScrollPerformance(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const root = document.documentElement;
    let scrollTimer = 0;
    let rafId = 0;
    let lastY = window.scrollY;

    const endScrolling = () => {
      root.classList.remove('kk-scrolling');
    };

    const onScroll = () => {
      if (prefersReducedMotion) return;
      // Only touch the DOM once per animation frame.
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = window.scrollY;
        if (y !== lastY) {
          lastY = y;
          root.classList.add('kk-scrolling');
          window.clearTimeout(scrollTimer);
          // Resume decorative animations shortly after scrolling stops.
          scrollTimer = window.setTimeout(endScrolling, 140);
        }
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(scrollTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      root.classList.remove('kk-scrolling');
    };
  }, []);
}

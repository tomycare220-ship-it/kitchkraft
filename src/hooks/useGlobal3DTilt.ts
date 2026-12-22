import { useEffect } from 'react';
import { computeTilt3D } from '../utils/tilt3d';

const TILT_SELECTOR = '.kk-3d-card, .kk-3d-tile, .kk-3d-card-dark';

function resetElementTilt(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty('--kk-rx', '0deg');
  el.style.setProperty('--kk-ry', '0deg');
  el.style.setProperty('--kk-mx', '50%');
  el.style.setProperty('--kk-my', '50%');
}

/**
 * Delegated, rAF-throttled global 3D perspective tilt + glass reflection controller.
 * Applies subtle cursor-following perspective tilt to every `.kk-3d-card`,
 * `.kk-3d-tile`, and `.kk-3d-card-dark` element with zero React re-renders.
 * Respects `prefers-reduced-motion: reduce` and skips coarse touch pointers.
 */
export function useGlobal3DTilt(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');

    if (prefersReducedMotion.matches || coarsePointer.matches) {
      return;
    }

    let activeEl: HTMLElement | null = null;
    let activeRect: DOMRect | null = null;
    let rafId = 0;
    let lastClientX = 0;
    let lastClientY = 0;

    const applyTiltFrame = () => {
      rafId = 0;
      if (!activeEl || !activeRect) return;
      const maxTilt = activeEl.classList.contains('kk-3d-tile') ? 4 : 4.8;
      const { rotateX, rotateY, glareX, glareY } = computeTilt3D(
        lastClientX,
        lastClientY,
        activeRect,
        maxTilt
      );
      activeEl.style.setProperty('--kk-rx', `${rotateX}deg`);
      activeEl.style.setProperty('--kk-ry', `${rotateY}deg`);
      activeEl.style.setProperty('--kk-mx', `${glareX}%`);
      activeEl.style.setProperty('--kk-my', `${glareY}%`);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const target = event.target as HTMLElement | null;
      const nextEl = target ? (target.closest(TILT_SELECTOR) as HTMLElement | null) : null;

      if (nextEl !== activeEl) {
        resetElementTilt(activeEl);
        activeEl = nextEl;
        // Measure once when the hovered card changes instead of on every pointer move (avoids layout thrash).
        activeRect = activeEl ? activeEl.getBoundingClientRect() : null;
      }

      if (!activeEl) return;

      lastClientX = event.clientX;
      lastClientY = event.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyTiltFrame);
      }
    };

    const handleWindowLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resetElementTilt(activeEl);
      activeEl = null;
      activeRect = null;
    };

    // Re-measure the active card when the window resizes or scrolls under the pointer.
    const handleRectInvalidated = () => {
      if (activeEl) activeRect = activeEl.getBoundingClientRect();
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handleWindowLeave, { passive: true });
    window.addEventListener('blur', handleWindowLeave);
    window.addEventListener('resize', handleRectInvalidated, { passive: true });
    window.addEventListener('scroll', handleRectInvalidated, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      resetElementTilt(activeEl);
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handleWindowLeave);
      window.removeEventListener('blur', handleWindowLeave);
      window.removeEventListener('resize', handleRectInvalidated);
      window.removeEventListener('scroll', handleRectInvalidated);
    };
  }, []);
}

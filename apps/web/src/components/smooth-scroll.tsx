"use client";
import Lenis from "lenis";
import { useEffect } from "react";

/**
 * Eases wheel and trackpad scrolling, so a notched mouse glides instead of jumping. Touch stays native.
 * Lenis drives the real window scroll, so sticky, IntersectionObserver and scroll timelines keep working;
 * its frame loop runs only while a scroll is easing. Reduced motion gets 1:1 scrolling (Lenis default).
 */
export function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis({ autoRaf: true, lerp: 0.12, allowNestedScroll: true, stopInertiaOnNavigate: true, anchors: { offset: -88 } });
    return () => lenis.destroy();
  }, []);
  return null;
}

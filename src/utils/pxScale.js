// ── JS twin of the CSS variable --px (see :root in styles.css) ─────────────────
// 1 until the screen is bigger than the 1080p design (1920 x 950 of viewport),
// then it grows with the screen: 2 on a 4K display. Use it for the sizes that are
// computed in JS (orbit radius, gallery widths...); in CSS write calc(N * var(--px)).
import { useEffect, useState } from "react";

export const DESIGN_WIDTH = 1920;
export const DESIGN_HEIGHT = 950;

// the same formula as the CSS: max(1, min(width / 1920, height / 950))
export function getPxScale() {
  if (typeof window === "undefined") return 1;
  return Math.max(1, Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT));
}

// re-renders on resize with the current scale
export function usePxScale() {
  const [scale, setScale] = useState(getPxScale);
  useEffect(() => {
    const onResize = () => setScale(getPxScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return scale;
}

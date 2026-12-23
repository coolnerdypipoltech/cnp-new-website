// ── HERO LOGO — the brand logo, moved piece by piece ──────────────────────────
// The movement is the one of monopo.vn's opening: a piece rises from below while it fades in,
// and later leaves upwards (expo out / expo in-out, with a short linear fade).
// After the first entrance three turns loop. They are that same movement, in a different order:
//   blocks  — monogram, then NERDY PEOPLE, then the tagline
//   wave    — letter by letter, left to right
//   italic  — from the centre outwards, leaning like italics and standing up as they land
import React, { useLayoutEffect, useRef } from "react";
import { COOL_LETTERS, COOL_STAR } from "./coolMarkPaths";
import "./HeroLogo.css";

// ── TUNE HERE ── (milliseconds; `travel` is a share of the logo's height)
const TIMING = {
  arrive: 1400,   // rising into place
  leave: 1000,    // going up and away
  fade: 500,      // opacity
  blank: 150,     // how long a piece stays away before coming back
  rest: 5000,     // the whole logo stands still between turns
  travel: 0.4,
};
const EASE_ARRIVE = "cubic-bezier(0.16, 1, 0.3, 1)";   // expo out
const EASE_LEAVE = "cubic-bezier(0.87, 0, 0.13, 1)";   // expo in-out

// CNP_Brand_hero.png is CNP_Brand.png at a quarter of its size. Every box below is [x0, y0, x1, y1]
// in its pixels: if the logo changes, export it again and measure the boxes again.
const ART = `${process.env.PUBLIC_URL}/assets/logo/CNP_Brand_hero.png`;
const ART_W = 3712;
const ART_H = 1222;
const INK = [255, 3414]; // where the drawing starts and ends, sideways

const NERDY_PEOPLE = [
  [1077, 396, 1250, 748], [1291, 396, 1442, 748], [1474, 396, 1644, 748], [1676, 396, 1843, 748],
  [1855, 396, 2044, 748], // N E R D Y
  [2149, 396, 2314, 748], [2343, 396, 2494, 748], [2505, 488, 2867, 656], [2896, 396, 3060, 748],
  [3090, 396, 3236, 748], [3262, 396, 3414, 748], // P E O P L E
];
const TAGLINE = [
  [1084, 802, 1850, 904], // COOLTURE
  [1899, 802, 2634, 904], // CREATIVE
  [2682, 802, 3413, 904], // COMPANY
];

// the "COOL" monogram is vector (COOL_icon.svg), placed exactly where the art draws it
const MARK = { x: 255, y: 209, w: 741, h: 811, viewW: 194.56, viewH: 213.25 };
const COOL_BOXES = [
  [255, 353, 448, 942], [396, 261, 634, 1020], [596, 209, 886, 1020], [804, 355, 996, 943], // C O O L
];
const STAR_BOX = [748, 209, 887, 377];

const pad = ([x0, y0, x1, y1]) => [x0 - 3, y0 - 3, x1 + 3, y1 + 3]; // keeps the soft edges

const PIECES = [
  ...COOL_BOXES.map((box, i) => ({ key: `cool${i}`, line: "mark", box, path: COOL_LETTERS[i], fill: "#fff" })),
  ...NERDY_PEOPLE.map((box, i) => ({ key: `name${i}`, line: "name", box: pad(box) })),
  ...TAGLINE.map((box, i) => ({ key: `tag${i}`, line: "tag", box: pad(box) })),
  { key: "star", line: "star", box: STAR_BOX, path: COOL_STAR, fill: "#1d1d1b" }, // last: it sits on top
].map((p) => ({ ...p, x: ((p.box[0] + p.box[2]) / 2 - INK[0]) / (INK[1] - INK[0]) })); // 0 left … 1 right

// ── the three turns: when each piece starts, and how much it leans while moving ──
const TURNS = [
  (p) => ({ delay: { mark: 0, name: 160, tag: 320, star: 600 }[p.line], lean: 0 }),
  (p) => ({ delay: p.line === "star" ? 1300 : p.x * 1100, lean: 0 }),
  (p) => ({ delay: p.line === "star" ? 1200 : Math.abs(p.x - 0.5) * 1800, lean: -14 }),
];

// One piece, one turn. `first` is the opening: there is nothing to take away yet.
function movePiece(el, piece, { delay, lean }, travel, first) {
  const isStar = piece.line === "star"; // the star does not rise: it spins open
  const below = isStar ? "rotate(-180deg) scale(0)" : `translateY(${travel}px) skewX(${lean}deg)`;
  const above = isStar ? "rotate(180deg) scale(0)" : `translateY(${-travel}px) skewX(${-lean}deg)`;
  const moves = [];
  let start = delay;

  if (!first) {
    const leave = { duration: TIMING.leave, delay, easing: EASE_LEAVE, fill: "forwards" };
    moves.push(el.animate([{ transform: "none" }, { transform: above }], leave));
    moves.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TIMING.fade, delay, fill: "forwards" }));
    start = delay + TIMING.fade + TIMING.blank; // once it can't be seen, it comes back from below
  }

  // the opening also holds each piece hidden until its moment (fill "both")
  const fill = first ? "both" : "forwards";
  moves.push(
    el.animate([{ transform: below }, { transform: "none" }], {
      duration: TIMING.arrive, delay: start, easing: EASE_ARRIVE, fill,
    })
  );
  moves.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: TIMING.fade, delay: start, fill }));
  return moves;
}

const pct = (n) => `${+(n * 100).toFixed(4)}%`;

function HeroLogo({ className = "" }) {
  const ref = useRef(null);

  // layout effect: the logo must not be painted whole before its opening begins
  useLayoutEffect(() => {
    const root = ref.current;
    const pieces = [...root.querySelectorAll(".brandmark__piece")];

    // no motion wanted: just the logo
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !root.animate) {
      root.classList.add("is-ready");
      return undefined;
    }

    let alive = true;
    let onScreen = true;
    let timer = 0;
    let running = [];

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
    });
    observer.observe(root);

    const wait = (ms) => new Promise((resolve) => { timer = window.setTimeout(resolve, ms); });

    const play = (turn, first) => {
      const travel = root.offsetHeight * TIMING.travel;
      running = PIECES.flatMap((p, i) => movePiece(pieces[i], p, turn(p), travel, first));
      return Promise.all(running.map((a) => a.finished)).then(() => {
        running.forEach((a) => a.cancel()); // the end of a turn is the logo at rest: nothing to keep
      });
    };

    const loop = async () => {
      if (!alive) return;
      const opening = play(TURNS[0], true);
      root.classList.add("is-ready");
      await opening;
      let n = 1;
      while (alive) {
        await wait(TIMING.rest);
        // nobody is looking: try again after another rest
        if (!alive || document.hidden || !onScreen) continue;
        await play(TURNS[n % TURNS.length], false);
        n += 1;
      }
    };

    const art = new Image();
    art.src = ART;
    art.decode()
      .catch(() => {}) // the letters will show up when the file does
      .then(loop)
      .catch(() => {}); // animations cancelled on unmount

    return () => {
      alive = false;
      window.clearTimeout(timer);
      observer.disconnect();
      running.forEach((a) => a.cancel());
      root.classList.remove("is-ready");
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`brandmark ${className}`}
      role="img"
      aria-label="Cool Nerdy People — Coolture Creative Company"
    >
      {PIECES.map(({ key, box: [x0, y0, x1, y1], path, fill }) => {
        const w = x1 - x0;
        const h = y1 - y0;
        const style = { left: pct(x0 / ART_W), top: pct(y0 / ART_H), width: pct(w / ART_W), height: pct(h / ART_H) };
        if (!path) {
          // a window onto the art, showing only this piece
          style.backgroundImage = `url(${ART})`;
          style.backgroundSize = `${pct(ART_W / w)} ${pct(ART_H / h)}`;
          style.backgroundPosition = `${pct(x0 / (ART_W - w))} ${pct(y0 / (ART_H - h))}`;
        }
        const sx = MARK.viewW / MARK.w;
        const sy = MARK.viewH / MARK.h;
        return (
          <span key={key} className="brandmark__piece" style={style} aria-hidden="true">
            {path && (
              <svg viewBox={`${(x0 - MARK.x) * sx} ${(y0 - MARK.y) * sy} ${w * sx} ${h * sy}`} preserveAspectRatio="none">
                <path d={path} fill={fill} />
              </svg>
            )}
          </span>
        );
      })}
    </div>
  );
}

export default HeroLogo;

// ── NAV (logo only) ───────────────────────────────────────────────
import React, { useState, useEffect, useRef } from 'react';
import { CNP_SOCIAL } from "../data";
import { getPxScale } from "../utils/pxScale";
const SOCIAL_ICONS = {
  linkedin: {
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" width="100%">
        <path d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1 4.98 2.12 4.98 3.5zM.2 8h4.6v15H.2V8zm7.4 0h4.4v2.05h.06c.61-1.16 2.1-2.38 4.32-2.38 4.62 0 5.47 3.04 5.47 7V23h-4.6v-6.4c0-1.53-.03-3.5-2.13-3.5-2.13 0-2.46 1.66-2.46 3.38V23H7.6V8z" />
      </svg>
    ),
    label: "LinkedIn",
    sub: "Connect with us",
    link: "https://mx.linkedin.com/company/coolnerdypeople",
  },
  instagram: {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" width="100%">
        <rect
          x="2"
          y="2"
          width="20"
          height="20"
          rx="5.5"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1.4" fill="currentColor" />
      </svg>
    ),
    label: "Instagram",
    sub: "Follow our work",
    link: "https://www.instagram.com/coolnerdypeople",
  },
  spacer: {
    icon: (
      <img src={`${process.env.PUBLIC_URL}/assets/icons/Signal.png`} alt="" loading="lazy"/>
    ),
    label: "",
    sub: "",
    link: "",
  },
};

function SocialBtn({ s }) {
  const [hovered, setHovered] = React.useState(false);
  const data = SOCIAL_ICONS[s.id];
  if (s.id === "spacer") {
    return (
      <></>
    );
  }
  return (
    <div
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      <a
        className={`social-btn${hovered ? " social-btn--hover" : ""}`}
        href={data.link || s.href}
        target="_blank"
        style={{ width: "calc(30 * var(--px) * var(--fnav-s))", height: "calc(30 * var(--px) * var(--fnav-s))" }}
        rel="noreferrer noopener"
        aria-label={data.label || s.label}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <span className="social-btn__icon" style={{ width: "calc(14 * var(--px) * var(--fnav-s))", height: "calc(14 * var(--px) * var(--fnav-s))" }}>{data.icon}</span>
      </a>


    </div>
  );
}

function SocialBar() {
  return (
    <div className="social-bar">
      {CNP_SOCIAL.map((s) => (
        <SocialBtn key={s.id} s={s} />
      ))}
    </div>
  );
}



const NAV_SECTIONS = [
  { label: 'Home',    id: 'top' },
  { label: 'About',  id: 'about' },
  { label: 'Collabs', id: 'proyectos' },
  { label: 'The Spark',  id: 'services' },
  { label: 'Drops',     id: 'drops' },
  { label: 'Contact',  id: 'contacto' },
];

// ── Floating menu: fixed in the top-right corner ──────────────────
const FNAV_SCALE = 1;                  // 1 = original size; the whole menu is sized off this
const FNAV_BASE_SIZE = 44 * FNAV_SCALE; // button diameter in px (1080p design)
const FNAV_BASE_MARGIN = 12;           // gap between the button and the screen edge (1080p design)
// These are 1080p design px. On a bigger screen they grow with it (getPxScale, the JS twin of
// var(--px)); the menu's CSS does the same, so the icon's maths keep matching what is drawn.
const fnavSize = () => FNAV_BASE_SIZE * getPxScale();
const fnavMargin = () => FNAV_BASE_MARGIN * getPxScale();

function FloatingMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const audioRef = useRef(null);
  const hoverOpened = useRef(false);   // the pointer, not a click, opened the menu

  const scrollTo = (id) => {
    setOpen(false);
    if (id === 'top') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const playClick = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(`${process.env.PUBLIC_URL}/assets/audio/sound1.mp3`);
    }
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch(() => {});
  };

  useEffect(() => {
    if (!open) hoverOpened.current = false;
  }, [open]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div
      className="fnav"
      ref={ref}
      style={{ '--fnav-s': FNAV_SCALE, '--fnav-m': `calc(${FNAV_BASE_MARGIN} * var(--px))` }}
    >
      <div className={`fnav__menu${open ? ' fnav__menu--open' : ''}`}>
        {NAV_SECTIONS.map((s, i) => (
          <button
            key={s.id}
            className="fnav__item"
            // --i: top-to-bottom order (phones); --r: distance from the trigger, so the row unfolds from it (desktop)
            style={{ '--i': i, '--r': NAV_SECTIONS.length - i }}
            onClick={() => {
              scrollTo(s.id);
              playClick();
            }}
          >
            {s.label}
          </button>
        ))}
        <SocialBar />
        <div className="fnav__pad" />
      </div>
      <button
        className={`fnav__trigger${open ? ' fnav__trigger--open' : ''}`}
        onClick={() => {
          // a click on a menu the hover has just opened keeps it open; the next click closes it
          if (hoverOpened.current) hoverOpened.current = false;
          else setOpen((o) => !o);
          playClick();
        }}
        onPointerEnter={(e) => {
          // hover opens the menu for a mouse only; touch uses tap
          if (e.pointerType === "mouse" && !open) {
            hoverOpened.current = true;
            setOpen(true);
          }
        }}
        aria-label="Menu"
        aria-expanded={open}
      >
        <span className="fnav__pulse" aria-hidden="true" />
        <img className="fnav__icon" src={ `${process.env.PUBLIC_URL}/assets/icons/CNP_Star_2.svg`} alt="Nerdy People" draggable={false} loading="lazy"/>
      </button>
    </div>
  );
}

// ── Draggable icon: just an image that can be parked on any screen edge ──
const ICON_BASE_SIZE = 49;             // px, native size of COOL_icon.svg (1080p design)
const ICON_BASE_GAP = 10;              // clearance kept between the icon and the menu button (1080p design)
const iconSize = () => ICON_BASE_SIZE * getPxScale();
const iconMargin = () => fnavMargin(); // gap kept between the icon and the screen edge
const iconGap = () => ICON_BASE_GAP * getPxScale();
const ICON_DRAG_THRESHOLD = 5;         // px a press must move before it counts as a drag
const ICON_STORAGE_KEY = "cnp:cool-icon-dock";

// Marble physics for the icon (px, seconds). While held it chases the pointer on a springy
// "rubber band", so it feels heavy; thrown, it rolls with constant resistance and bounces off
// the screen edges like glass; when it runs out of speed it glides into the nearest edge.
const MARBLE_STEP = 1 / 120;           // physics step: every frame is split into steps this small
const MARBLE_FOLLOW_FREQ = 22;         // rad/s: how stiffly it chases the pointer while held (lower = heavier)
const MARBLE_FOLLOW_DAMPING = 0.75;    // under 1 it overshoots a little, like a weight on a band
const MARBLE_THROW_SPEED = 220;        // px/s it needs on release to keep rolling instead of settling
const MARBLE_MAX_SPEED = 3600;         // px/s cap, so a wild flick can't skip over a wall
const MARBLE_ROLL_DECEL = 520;         // px/s² of constant rolling resistance
const MARBLE_AIR_DRAG = 0.25;          // extra deceleration, per second, proportional to speed
const MARBLE_BOUNCE = 0.86;            // share of its speed it keeps when bouncing off an edge
const MARBLE_WALL_GRIP = 0.97;         // share of its sliding speed it keeps along the edge it hits
const MARBLE_GLIDE_SPEED = 140;        // px/s below which it stops rolling and glides to the nearest edge
const MARBLE_GLIDE_ACCEL = 480;        // px/s² the glide may change its velocity by: it has mass, so it curves round instead of snapping
const MARBLE_GLIDE_EASE_IN = 0.2;      // s the glide takes to build up to that, so it never starts with a jerk
const MARBLE_GLIDE_TOP_SPEED = 240;    // px/s cruising speed of the glide: a long way to the edge is a calm roll, not a lunge
const MARBLE_GLIDE_SETTLE = 6;         // 1/s: over the last few px it eases in exponentially, so it arrives without overshoot
const MARBLE_GLIDE_MAX_S = 6;          // safety cap on how long the glide can take
const MARBLE_MAX_ROLL_S = 8;           // safety cap on how long it can keep rolling
const MARBLE_HIT_SPEED = 90;           // px/s it must be going when it meets an edge for that to count as a hit
const MARBLE_TINT_HOLD_MS = 500;      // how long it keeps its colour once it has come to rest, before going back to white
// Each hit repaints its background with a different one of these (it starts white). They are all
// light enough for the black logo to stay readable.
const MARBLE_TINTS = ["#e2ff0d", "#ffea2e", "#fa7af5", "#f95c4b", "#2892fb", "#d142a4", "#ff9d2e", "#5de2c4"];

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

const getViewport = () => ({
  w: document.documentElement.clientWidth,
  h: document.documentElement.clientHeight,
});

// Range the icon's top-left corner can take while docked.
const getBounds = () => {
  const { w, h } = getViewport();
  const margin = iconMargin();
  const size = iconSize();
  return {
    minX: margin,
    minY: margin,
    maxX: Math.max(margin, w - size - margin),
    maxY: Math.max(margin, h - size - margin),
  };
};

// Where the icon can sit along each edge. The top-right corner belongs to the menu
// button, so the icon stops short of it: on the right edge it starts below the button,
// on the top edge it ends to the left of it.
const edgeRange = (edge) => {
  const { minX, minY, maxX, maxY } = getBounds();
  const belowButtonY = Math.min(maxY, minY + fnavSize() + iconGap());
  const leftOfButtonX = Math.max(minX, maxX - fnavSize() - iconGap());
  switch (edge) {
    case "left":  return { fixed: minX, lo: minY, hi: maxY, vertical: true };
    case "right": return { fixed: maxX, lo: belowButtonY, hi: maxY, vertical: true };
    case "top":   return { fixed: minY, lo: minX, hi: leftOfButtonX, vertical: false };
    default:      return { fixed: maxY, lo: minX, hi: maxX, vertical: false };
  }
};

// A dock is { edge, t }: the edge the icon sits on and how far along its allowed range
// (0–1). It is stored this way, not as pixels, so it survives window resizes.
const DEFAULT_DOCK = { edge: "right", t: 0 };  // right edge, right under the menu button

const dockToXY = ({ edge, t }) => {
  const { fixed, lo, hi, vertical } = edgeRange(edge);
  const along = lo + t * (hi - lo);
  return vertical ? { x: fixed, y: along } : { x: along, y: fixed };
};

const xyToDock = (x, y) => {
  const { minX, minY, maxX, maxY } = getBounds();
  const dist = { left: x - minX, right: maxX - x, top: y - minY, bottom: maxY - y };
  const edge = Object.keys(dist).reduce((a, b) => (dist[b] < dist[a] ? b : a));
  const { lo, hi, vertical } = edgeRange(edge);
  return { edge, t: clamp(((vertical ? y : x) - lo) / (hi - lo || 1), 0, 1) };
};

const loadDock = () => {
  try {
    const d = JSON.parse(localStorage.getItem(ICON_STORAGE_KEY));
    if (["left", "right", "top", "bottom"].includes(d?.edge) && Number.isFinite(d.t)) {
      return { edge: d.edge, t: clamp(d.t, 0, 1) };
    }
  } catch (err) {
    /* storage unavailable or corrupt: use the default spot */
  }
  return DEFAULT_DOCK;
};

function DraggableIcon() {
  const [dock, setDock] = useState(loadDock);
  const [pos, setPos] = useState(() => dockToXY(dock));
  const [held, setHeld] = useState(false);      // a pointer is dragging it
  const [moving, setMoving] = useState(false);  // the physics loop is running (held, thrown or gliding)
  const [tint, setTint] = useState(null);        // background colour; null = the original white
  const tintRef = useRef(null);                  // same value, readable from the physics loop
  const ball = useRef({ x: pos.x, y: pos.y, vx: 0, vy: 0 });
  // mode: "drag" (chasing the pointer at tx,ty), "roll" (thrown) or "glide" (easing into the edge at tx,ty)
  const sim = useRef({ raf: null, mode: "drag", tx: 0, ty: 0, t: 0, last: 0, tintTimer: null });
  const grab = useRef(null);                    // the press that is (maybe) dragging it

  // Keep the icon on its edge when the usable screen area changes. window "resize"
  // misses a scrollbar appearing/disappearing, so <html> is observed as well.
  useEffect(() => {
    const sync = () => {
      if (sim.current.raf !== null || grab.current?.moved) return;
      const n = dockToXY(dock);
      ball.current = { x: n.x, y: n.y, vx: 0, vy: 0 };
      setPos((p) => (n.x === p.x && n.y === p.y ? p : n));
    };
    sync();
    window.addEventListener("resize", sync);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    if (ro) ro.observe(document.documentElement);
    return () => {
      window.removeEventListener("resize", sync);
      if (ro) ro.disconnect();
    };
  }, [dock]);

  // Don't leave an animation frame running if the icon unmounts mid-roll
  useEffect(() => {
    const s = sim.current;
    return () => {
      if (s.raf !== null) cancelAnimationFrame(s.raf);
      clearTimeout(s.tintTimer);
    };
  }, []);

  // A hit repaints the background, always with a colour other than the one it has now
  const recolor = () => {
    const pool = MARBLE_TINTS.filter((c) => c !== tintRef.current);
    tintRef.current = pool[Math.floor(Math.random() * pool.length)];
    setTint(tintRef.current);
  };

  // Once the icon has come to rest it keeps its colour a while, then goes back to white;
  // moving again (see startSim) cancels that
  const cancelTintReset = () => {
    clearTimeout(sim.current.tintTimer);
    sim.current.tintTimer = null;
  };
  const scheduleTintReset = () => {
    cancelTintReset();
    if (tintRef.current === null) return;
    sim.current.tintTimer = setTimeout(() => {
      sim.current.tintTimer = null;
      tintRef.current = null;
      setTint(null);
    }, MARBLE_TINT_HOLD_MS);
  };

  const stopSim = () => {
    if (sim.current.raf !== null) cancelAnimationFrame(sim.current.raf);
    sim.current.raf = null;
    setMoving(false);
  };

  // Park the icon exactly on the nearest allowed edge and remember it
  const commit = () => {
    const next = xyToDock(ball.current.x, ball.current.y);
    const p = dockToXY(next);
    ball.current = { x: p.x, y: p.y, vx: 0, vy: 0 };
    stopSim();
    scheduleTintReset();
    setDock(next);
    setPos(p);
    try { localStorage.setItem(ICON_STORAGE_KEY, JSON.stringify(next)); } catch (err) { /* ignore */ }
  };

  // Stop rolling and glide (with whatever speed it has left) into the nearest edge
  const beginGlide = () => {
    const s = sim.current;
    const t = dockToXY(xyToDock(ball.current.x, ball.current.y));
    s.mode = "glide";
    s.t = 0;
    s.tx = t.x;
    s.ty = t.y;
  };

  const tick = (now) => {
    const s = sim.current;
    const b = ball.current;
    const frame = clamp((now - s.last) / 1000, 0, 0.05);
    s.last = now;
    const steps = Math.max(1, Math.ceil(frame / MARBLE_STEP));
    const h = frame / steps;
    const { minX, minY, maxX, maxY } = getBounds();
    // only a thrown ball bounces; one being dragged or gliding in just stops against the wall
    const bounce = s.mode === "roll" ? MARBLE_BOUNCE : 0;
    let hit = false;

    for (let i = 0; i < steps; i++) {
      s.t += h;
      let ax = 0;
      let ay = 0;
      if (s.mode === "drag") {
        const w = MARBLE_FOLLOW_FREQ;
        ax = w * w * (s.tx - b.x) - 2 * MARBLE_FOLLOW_DAMPING * w * b.vx;
        ay = w * w * (s.ty - b.y) - 2 * MARBLE_FOLLOW_DAMPING * w * b.vy;
      } else if (s.mode === "glide") {
        // steer towards the velocity that would carry it to the edge and stop there (cruise, then brake
        // along a sqrt profile, then settle exponentially), changing velocity by a limited amount per
        // second: whatever speed and direction it had on arrival bends smoothly into the glide
        const gx = s.tx - b.x;
        const gy = s.ty - b.y;
        const dist = Math.hypot(gx, gy);
        const want = dist > 0
          ? Math.min(MARBLE_GLIDE_TOP_SPEED, Math.sqrt(1.6 * MARBLE_GLIDE_ACCEL * dist), MARBLE_GLIDE_SETTLE * dist)
          : 0;
        const ex = (dist > 0 ? (gx / dist) * want : 0) - b.vx;
        const ey = (dist > 0 ? (gy / dist) * want : 0) - b.vy;
        const err = Math.hypot(ex, ey);
        const r = clamp(s.t / MARBLE_GLIDE_EASE_IN, 0, 1);
        const dv = MARBLE_GLIDE_ACCEL * r * r * (3 - 2 * r) * h;
        const k = err > dv ? dv / err : 1;
        b.vx += ex * k;
        b.vy += ey * k;
      } else {
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > 0) {
          const decel = Math.min(speed / h, MARBLE_ROLL_DECEL + MARBLE_AIR_DRAG * speed);
          ax = (-b.vx / speed) * decel;
          ay = (-b.vy / speed) * decel;
        }
      }
      b.vx += ax * h;
      b.vy += ay * h;
      const fast = Math.hypot(b.vx, b.vy);
      if (fast > MARBLE_MAX_SPEED) {
        b.vx *= MARBLE_MAX_SPEED / fast;
        b.vy *= MARBLE_MAX_SPEED / fast;
      }
      b.x += b.vx * h;
      b.y += b.vy * h;

      // how fast it is going into an edge it has just reached (0 if it isn't meeting one)
      const into = Math.max(
        (b.x < minX && b.vx < 0) || (b.x > maxX && b.vx > 0) ? Math.abs(b.vx) : 0,
        (b.y < minY && b.vy < 0) || (b.y > maxY && b.vy > 0) ? Math.abs(b.vy) : 0,
      );
      if (into >= MARBLE_HIT_SPEED) hit = true;

      if (b.x < minX) { b.x = minX; if (b.vx < 0) { b.vx *= -bounce; b.vy *= MARBLE_WALL_GRIP; } }
      else if (b.x > maxX) { b.x = maxX; if (b.vx > 0) { b.vx *= -bounce; b.vy *= MARBLE_WALL_GRIP; } }
      if (b.y < minY) { b.y = minY; if (b.vy < 0) { b.vy *= -bounce; b.vx *= MARBLE_WALL_GRIP; } }
      else if (b.y > maxY) { b.y = maxY; if (b.vy > 0) { b.vy *= -bounce; b.vx *= MARBLE_WALL_GRIP; } }
    }

    setPos((p) => (p.x === b.x && p.y === b.y ? p : { x: b.x, y: b.y }));
    if (hit) recolor();   // once per frame, so a corner hit doesn't flash two colours

    const speed = Math.hypot(b.vx, b.vy);
    if (s.mode === "roll" && (speed < MARBLE_GLIDE_SPEED || s.t > MARBLE_MAX_ROLL_S)) {
      beginGlide();
    } else if (
      s.mode === "glide" &&
      ((Math.abs(s.tx - b.x) < 0.5 && Math.abs(s.ty - b.y) < 0.5 && speed < 12) || s.t > MARBLE_GLIDE_MAX_S)
    ) {
      commit();
      return;
    }
    s.raf = requestAnimationFrame(tick);
  };

  const startSim = () => {
    const s = sim.current;
    if (s.raf !== null) return;
    cancelTintReset();
    s.last = performance.now();
    s.raf = requestAnimationFrame(tick);
    setMoving(true);
  };

  const onPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const s = sim.current;
    const caught = s.raf !== null;   // grabbing it mid-roll catches it
    if (!caught) ball.current = { x: pos.x, y: pos.y, vx: 0, vy: 0 };
    const b = ball.current;
    grab.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      ox: e.clientX - b.x,
      oy: e.clientY - b.y,
      caught,
      moved: false,
    };
    if (caught) {
      s.mode = "drag";
      s.tx = b.x;
      s.ty = b.y;
      setHeld(true);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < ICON_DRAG_THRESHOLD) return;
      g.moved = true;
      sim.current.mode = "drag";
      sim.current.tx = ball.current.x;
      sim.current.ty = ball.current.y;
      setHeld(true);
      startSim();
    }
    const { minX, minY, maxX, maxY } = getBounds();
    sim.current.tx = clamp(e.clientX - g.ox, minX, maxX);
    sim.current.ty = clamp(e.clientY - g.oy, minY, maxY);
  };

  // Release: with enough speed the icon keeps rolling, otherwise it glides into the nearest edge
  const onPointerEnd = (e) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    setHeld(false);
    if (!g.moved && !g.caught) return;

    const s = sim.current;
    const b = ball.current;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      commit();
    } else if (e.type !== "pointercancel" && Math.hypot(b.vx, b.vy) >= MARBLE_THROW_SPEED) {
      s.mode = "roll";
      s.t = 0;
    } else {
      beginGlide();
    }
  };

  return (
    <div
      className={`cool-icon${held ? ' cool-icon--held' : ''}${moving ? ' cool-icon--moving' : ''}`}
      style={{ left: pos.x, top: pos.y, width: `calc(${ICON_BASE_SIZE} * var(--px))`, height: `calc(${ICON_BASE_SIZE} * var(--px))` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {/* the round background is plain CSS so it can change colour; the SVG is just the logo */}
      <div className="cool-icon__body" style={tint ? { backgroundColor: tint } : undefined}>
        <img src={tint ? `${process.env.PUBLIC_URL}/assets/logo/COOL_icon.svg` : `${process.env.PUBLIC_URL}/assets/logo/COOL_icon_FondoBlanco.svg`} style={{height: "calc(30 * var(--px))", width: "auto"}} alt="" draggable={false} />
      </div>
    </div>
  );
}

function Nav() {
  return (
    <>
      <FloatingMenu />
      <DraggableIcon />
    </>
  );
}

export default Nav;

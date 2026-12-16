// Component created by Dominik Koch
// https://x.com/dominikkoch

import { useMemo, useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import "./OrbitImages.css";
import { useViewport } from "../context/ViewportContext";

// The orbit is advanced by hand, not by a looping tween, so it can brake and pick up again
// smoothly while the pointer rests on an item. Both are time constants of an exponential ease:
// about 95% of the change is done after three times the value.
const BRAKE_TAU = 0.35;   // seconds: how fast it slows once the pointer lands on an item
const RESUME_TAU = 0.6;   // seconds: how gently it speeds back up once the pointer leaves

function generateEllipsePath(cx, cy, rx, ry) {
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`;
}

function generateCirclePath(cx, cy, r) {
  return generateEllipsePath(cx, cy, r, r);
}

function generateSquarePath(cx, cy, size) {
  const h = size / 2;
  return `M ${cx - h} ${cy - h} L ${cx + h} ${cy - h} L ${cx + h} ${cy + h} L ${cx - h} ${cy + h} Z`;
}

function generateRectanglePath(cx, cy, w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return `M ${cx - hw} ${cy - hh} L ${cx + hw} ${cy - hh} L ${cx + hw} ${cy + hh} L ${cx - hw} ${cy + hh} Z`;
}

function generateTrianglePath(cx, cy, size) {
  const height = (size * Math.sqrt(3)) / 2;
  const hs = size / 2;
  return `M ${cx} ${cy - height / 1.5} L ${cx + hs} ${cy + height / 3} L ${cx - hs} ${cy + height / 3} Z`;
}

function generateStarPath(cx, cy, outerR, innerR, points) {
  const step = Math.PI / points;
  let path = "";
  for (let i = 0; i < 2 * points; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    path += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
  }
  return path + " Z";
}

function generateHeartPath(cx, cy, size) {
  const s = size / 30;
  return `M ${cx} ${cy + 12 * s} C ${cx - 20 * s} ${cy - 5 * s}, ${cx - 12 * s} ${cy - 18 * s}, ${cx} ${cy - 8 * s} C ${cx + 12 * s} ${cy - 18 * s}, ${cx + 20 * s} ${cy - 5 * s}, ${cx} ${cy + 12 * s}`;
}

function generateInfinityPath(cx, cy, w, h) {
  const hw = w / 2;
  const hh = h / 2;
  return `M ${cx} ${cy} C ${cx + hw * 0.5} ${cy - hh}, ${cx + hw} ${cy - hh}, ${cx + hw} ${cy} C ${cx + hw} ${cy + hh}, ${cx + hw * 0.5} ${cy + hh}, ${cx} ${cy} C ${cx - hw * 0.5} ${cy + hh}, ${cx - hw} ${cy + hh}, ${cx - hw} ${cy} C ${cx - hw} ${cy - hh}, ${cx - hw * 0.5} ${cy - hh}, ${cx} ${cy}`;
}

function generateWavePath(cx, cy, w, amplitude, waves) {
  const pts = [];
  const segs = waves * 20;
  const hw = w / 2;
  for (let i = 0; i <= segs; i++) {
    const x = cx - hw + (w * i) / segs;
    const y = cy + Math.sin((i / segs) * waves * 2 * Math.PI) * amplitude;
    pts.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
  }
  for (let i = segs; i >= 0; i--) {
    const x = cx - hw + (w * i) / segs;
    const y = cy - Math.sin((i / segs) * waves * 2 * Math.PI) * amplitude;
    pts.push(`L ${x} ${y}`);
  }
  return pts.join(" ") + " Z";
}

function HoverImage({ imgA, imgB, alt, text, onHover, onLeave }) {
  const [hovered, setHovered] = useState(false);
    const { isMobile } = useViewport();
  return (
    <div
      className={`orbit-image-pair${hovered ? " orbit-image-pair--hovered" : ""}`}
      onMouseEnter={() => { if(window.innerWidth > 1000) { setHovered(true); }  }}
      onMouseLeave={() => { 
        if(window.innerWidth > 1000) { setHovered(false); onLeave && onLeave(); }
      }}
      onClick={() => onHover && onHover()}
    >
      <img
        src={imgA}
        alt={alt}
        draggable={false}
        className="orbit-image orbit-image--a"
        loading="lazy"
      />
      <img
        src={imgB}
        alt={alt}
        draggable={false}
        className="orbit-image orbit-image--b"
        loading="lazy"
      />
      {(hovered ) && (
        <div style={{position: "absolute",
              marginTop: "120px",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              flexDirection: "column",
              width: "100%",}}>
          <span
            className="social-btn__tag"
            style={{
              position: "relative",
              border: "1px solid #00ABFF",
              display: "flex",
              top: "55px",
              alignSelf: "center",
              justifyContent: "center",
              alignItems: "center",
              padding: "4px 8px",
              paddingTop: "6px",
              marginLeft: "2px",
              borderRadius: "64px",
              flexDirection: "column",
              color: "var(--cnp-white)",
              width: "auto",
            }}
          >
            <span
              className="montserrat"
              style={{ textAlign: "center", color: "black", fontSize: "12px", width: text === "Our curated playlist" ? "140px" : "auto",  }}
            >
              {text}
            </span>
          </span>
        </div>
      )}

      {(isMobile ) && (
        <div style={{position: "absolute",
              marginTop: "120px",
              zIndex: "1000",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              flexDirection: "column",
              width: "100%",}}>
          <span
            className="social-btn__tag"
            style={{
              position: "relative",
              
              display: "flex",
              top: "200px",
              alignSelf: "center",
              justifyContent: "center",
              alignItems: "center",
              border: "1px solid #00ABFF",
           
              borderRadius: "64px",
              flexDirection: "column",
              color: "var(--cnp-white)",
              width: "100%",
            }}
          >
            <span
              className="montserrat"
              style={{ textAlign: "center", fontSize: "28px", width:  "100%", padding: "20px", color: "black", fontWeight: "500" }}
            >
              {text}
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

function OrbitItem({
  item,
  index,
  totalItems,
  path,
  itemSize,
  rotation,
  progress,
  fill,
  onHold,
}) {
  const itemOffset = fill ? (index / totalItems) * 100 : 0;

  const offsetDistance = useTransform(progress, (p) => {
    const offset = (((p + itemOffset) % 100) + 100) % 100;
    return `${offset}%`;
  });

  // an item that disappears while the pointer is on it must not leave the orbit stopped
  useEffect(() => () => onHold(index, false), [index, onHold]);

  // touch has no hover: a tap would otherwise leave the orbit stopped until the next tap
  const hold = (on) => (e) => {
    if (e.pointerType !== "touch") onHold(index, on);
  };

  return (
    <motion.div
      className="orbit-item"
      onPointerEnter={hold(true)}
      onPointerLeave={hold(false)}
      style={{
        width: itemSize,
        height: itemSize,
        offsetPath: `path("${path}")`,
        offsetRotate: "0deg",
        offsetAnchor: "center center",
        offsetDistance,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `rotate(${-rotation}deg)`,
        }}
      >
        {item}
      </div>
    </motion.div>
  );
}

export default function OrbitImages({
  images = [],
  altPrefix = "Orbiting image",
  itemCallbacks = {},
  shape = "ellipse",
  customPath,
  baseWidth = 1400,
  radiusX = 700,
  radiusY = 170,
  radius = 300,
  starPoints = 5,
  starInnerRatio = 0.5,
  rotation = -8,
  duration = 40,
  itemSize = 64,
  direction = "normal",
  fill = true,
  width = 100,
  height = 100,
  className = "",
  showPath = false,
  pathColor = "rgba(0,0,0,0.1)",
  pathWidth = 2,
  paused = false,
  centerContent,
  responsive = false,
}) {
  const containerRef = useRef(null);
  const [scale, setScale] = useState(null);

  const designCenterX = baseWidth / 2;
  const designCenterY = baseWidth / 2;

  const path = useMemo(() => {
    switch (shape) {
      case "circle":
        return generateCirclePath(designCenterX, designCenterY, radius);
      case "ellipse":
        return generateEllipsePath(
          designCenterX,
          designCenterY,
          radiusX,
          radiusY,
        );
      case "square":
        return generateSquarePath(designCenterX, designCenterY, radius * 2);
      case "rectangle":
        return generateRectanglePath(
          designCenterX,
          designCenterY,
          radiusX * 2,
          radiusY * 2,
        );
      case "triangle":
        return generateTrianglePath(designCenterX, designCenterY, radius * 2);
      case "star":
        return generateStarPath(
          designCenterX,
          designCenterY,
          radius,
          radius * starInnerRatio,
          starPoints,
        );
      case "heart":
        return generateHeartPath(designCenterX, designCenterY, radius * 2);
      case "infinity":
        return generateInfinityPath(
          designCenterX,
          designCenterY,
          radiusX * 2,
          radiusY * 2,
        );
      case "wave":
        return generateWavePath(
          designCenterX,
          designCenterY,
          radiusX * 2,
          radiusY,
          3,
        );
      case "custom":
        return (
          customPath || generateCirclePath(designCenterX, designCenterY, radius)
        );
      default:
        return generateEllipsePath(
          designCenterX,
          designCenterY,
          radiusX,
          radiusY,
        );
    }
  }, [
    shape,
    customPath,
    designCenterX,
    designCenterY,
    radiusX,
    radiusY,
    radius,
    starPoints,
    starInnerRatio,
  ]);

  useLayoutEffect(() => {
    if (!responsive || !containerRef.current) return;
    const updateScale = () => {
      if (!containerRef.current) return;
      setScale(containerRef.current.clientWidth / baseWidth);
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [responsive, baseWidth]);

  const progress = useMotionValue(0);
  const holdRef = useRef(new Set());   // items the pointer is on right now
  const speedRef = useRef(1);          // 1 = full speed, 0 = stopped

  const handleHold = useCallback((index, on) => {
    if (on) holdRef.current.add(index);
    else holdRef.current.delete(index);
  }, []);

  useEffect(() => {
    if (paused) return;
    const sign = direction === "reverse" ? -1 : 1;
    let raf;
    let last = null;
    const tick = (now) => {
      // a long gap (hidden tab) must not make the orbit jump
      const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;

      const target = holdRef.current.size > 0 ? 0 : 1;
      const tau = target === 0 ? BRAKE_TAU : RESUME_TAU;
      let speed = speedRef.current + (target - speedRef.current) * (1 - Math.exp(-dt / tau));
      if (Math.abs(target - speed) < 0.001) speed = target;
      speedRef.current = speed;

      if (speed > 0 && dt > 0) {
        const next = progress.get() + (sign * speed * dt * 100) / duration;
        progress.set(((next % 100) + 100) % 100);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress, duration, direction, paused]);

  const containerWidth = responsive
    ? "100%"
    : typeof width === "number"
      ? width
      : "100%";
  const containerHeight = responsive
    ? "auto"
    : typeof height === "number"
      ? height
      : typeof width === "number"
        ? width
        : "auto";

  const items = images.map((src, index) => {
    const isPair = src && typeof src === "object" && src.a && src.b;
    if (isPair) {
      return (
        <HoverImage
          key={src.a}
          imgA={src.a}
          imgB={src.b}
          text={src.text}
          alt={`${altPrefix} ${index + 1}`}
          onHover={itemCallbacks[index]?.onHover}
          onLeave={itemCallbacks[index]?.onLeave}
        />
      );
    }
    return (
      <img
        key={src}
        src={src}
        alt={`${altPrefix} ${index + 1}`}
        draggable={false}
        className="orbit-image"
      />
    );
  });

  return (
    <div
      ref={containerRef}
      className={`orbit-container ${className}`}
      style={{
        width: containerWidth,
        height: containerHeight,
        aspectRatio: responsive ? "1 / 1" : undefined,
      }}
      aria-hidden="true"
    >
      <div
        className={
          responsive
            ? "orbit-scaling-container orbit-scaling-container--responsive"
            : "orbit-scaling-container"
        }
        style={{
          width: responsive ? baseWidth : "100%",
          height: responsive ? baseWidth : "100%",
          transform:
            responsive && scale !== null
              ? `translate(-50%, -49%) scale(${scale})`
              : undefined,
          visibility: responsive && scale === null ? "hidden" : undefined,
        }}
      >
        <div
          className="orbit-rotation-wrapper"
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          {showPath && (
            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${baseWidth} ${baseWidth}`}
              className="orbit-path-svg"
            >
              <path
                d={path}
                fill="none"
                stroke={pathColor}
                strokeWidth={pathWidth / (scale ?? 1)}
              />
            </svg>
          )}

          {items.map((item, index) => (
            <OrbitItem
              key={index}
              item={item}
              index={index}
              totalItems={items.length}
              path={path}
              itemSize={itemSize}
              rotation={rotation}
              progress={progress}
              fill={fill}
              onHold={handleHold}
            />
          ))}
        </div>
      </div>

      {centerContent && (
        <div className="orbit-center-content">{centerContent}</div>
      )}
    </div>
  );
}

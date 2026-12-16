import { useCallback, useMemo, useRef, useState, useEffect } from "react";
import useBodyScrollLock from "../hooks/useBodyScrollLock";
import { useViewport } from "../context/ViewportContext";

import { gsap } from "gsap";
import { CNP_PROJECTS } from "../data";
import { VideoPlayer } from "../components/ProjectModal";




function BtnPop({ onClick, style, children, selected = false }) {
  const btnRef = useRef(null);
  const circleRef = useRef(null);
  const labelRef = useRef(null);
  const labelHoverRef = useRef(null);
  const tlRef = useRef(null);
  const tweenRef = useRef(null);
  // What the button should look like at rest: filled while selected or hovered
  const selectedRef = useRef(selected);
  const hoverRef = useRef(false);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    const btn = btnRef.current;
    const circle = circleRef.current;
    const label = labelRef.current;
    const labelHover = labelHoverRef.current;
    if (!btn || !circle) return;

    const layout = () => {
      // offsetWidth/Height ignore transforms (the hover scale, entrance animations),
      // which would otherwise make the circle too small to cover the button
      const w = btn.offsetWidth;
      const h = btn.offsetHeight;
      if (!w || !h) return; // not laid out yet; the ResizeObserver calls back once it is
      const R = ((w * w) / 4 + h * h) / (2 * h);
      const D = Math.ceil(2 * R) + 2;
      const delta =
        Math.ceil(R - Math.sqrt(Math.max(0, R * R - (w * w) / 4))) + 1;
      const originY = D - delta;

      circle.style.width = `${D}px`;
      circle.style.height = `${D}px`;
      circle.style.bottom = `-${delta}px`;

      gsap.set(circle, {
        xPercent: -50,
        scale: 0,
        transformOrigin: `50% ${originY}px`,
      });
      if (label) gsap.set(label, { y: 0 });
      if (labelHover) gsap.set(labelHover, { y: h + 12, opacity: 0 });

      // Rebuilding the timeline must not wipe the fill of a selected (or hovered) button:
      // keep how far the old one had got, or start filled if it should rest filled
      const wantsFill = selectedRef.current || hoverRef.current;
      const reached = tlRef.current ? tlRef.current.progress() : wantsFill ? 1 : 0;
      tweenRef.current?.kill();
      tlRef.current?.kill();
      const tl = gsap.timeline({ paused: true });
      tl.to(
        circle,
        {
          scale: 1.2,
          xPercent: -50,
          duration: 2,
          ease: "power3.easeOut",
          overwrite: "auto",
        },
        0,
      );
      if (label)
        tl.to(
          label,
          {
            y: -(h + 8),
            duration: 2,
            ease: "power3.easeOut",
            overwrite: "auto",
          },
          0,
        );
      if (labelHover) {
        gsap.set(labelHover, { y: Math.ceil(h + 100), opacity: 0 });
        tl.to(
          labelHover,
          {
            y: 0,
            opacity: 1,
            duration: 2,
            ease: "power3.easeOut",
            overwrite: "auto",
          },
          0,
        );
      }
      tlRef.current = tl;
      tl.progress(reached);
      // an animation that was cut short by the rebuild carries on towards its resting state
      const rest = wantsFill ? 1 : 0;
      if (reached !== rest) {
        tweenRef.current = tl.tweenTo(rest * tl.duration(), {
          duration: 0.3 * Math.abs(rest - reached),
          ease: "power3.easeOut",
          overwrite: "auto",
        });
      }
    };

    layout();
    window.addEventListener("resize", layout);
    // the button itself can change size without the window doing so (fonts loading, the
    // selected style dropping its border, responsive padding)
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(layout) : null;
    if (ro) ro.observe(btn);
    return () => {
      window.removeEventListener("resize", layout);
      if (ro) ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const tl = tlRef.current;
    if (!tl) return;
    tweenRef.current?.kill();
    tweenRef.current = tl.tweenTo(selected ? tl.duration() : 0, {
      duration: selected ? 0.3 : 0.2,
      ease: "power3.easeOut",
      overwrite: "auto",
    });
  }, [selected]);

  const handleEnter = () => {
    hoverRef.current = true;
    const tl = tlRef.current;
    if (!tl) return;
    tweenRef.current?.kill();
    tweenRef.current = tl.tweenTo(tl.duration(), {
      duration: 0.3,
      ease: "power3.easeOut",
      overwrite: "auto",
    });
  };

  const handleLeave = () => {
    hoverRef.current = false;
    if (selected) return;
    const tl = tlRef.current;
    if (!tl) return;
    tweenRef.current?.kill();
    tweenRef.current = tl.tweenTo(0, {
      duration: 0.2,
      ease: "power3.easeOut",
      overwrite: "auto",
    });
  };

  return (
    <button
      ref={btnRef}
      className="btn-pop"
      onClick={onClick}
      style={selected ? { ...style, border: "none" } : style}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      <span className="btn-pop__circle" ref={circleRef} aria-hidden="true" />
      <span className="btn-pop__label-stack">
        <span className="btn-pop__label" ref={labelRef}>
          {children}
        </span>
        <span
          className="btn-pop__label-hover"
          ref={labelHoverRef}
          aria-hidden="true"
        >
          {children}
        </span>
      </span>
    </button>
  );
}

// The cards of the Services tab, in order: each one opens in the lightbox, which steps through them.
// The cards are built in code (see .svc-card in styles.css); only the figure on top of each one is a
// picture, from assets/about. `art` places it on the card: left / top / width, in % of the card.
const SERVICES = [
  {
    id: "strategy",
    title: "STRATEGY",
    color: "#d13f9b",
    art: { file: "About-1.png", left: 13.7, top: 8.53, width: 76.4 },
    items: [
      "Brand Strategy & Positioning.",
      "Cultural Intelligence & Trend Forecasting.",
      "Strategic Insights & Findings.",
      "Listening.",
    ],
  },
  {
    id: "creativity",
    title: "CREATIVITY",
    color: "#3363cc",
    art: { file: "About-2.png", left: 26.6, top: 5.82, width: 51.3 },
    items: [
      "360° Campaigns.",
      "Digital Content.",
      "Full-Service Production.",
      "AI- Creative Workflows.",
      "Event Productions & Brand Experiences.",
      "Gamification.",
    ],
  },
  {
    id: "technology",
    title: "TECHNOLOGY",
    color: "#6639b4",
    art: { file: "About-4.png", left: 10.17, top: 5.87, width: 84 },
    items: [
      "Apps, WebApps and Web Development.",
      "Augmented Reality/ Virtual Reality/ Mixed Reality.",
      "AI Product Development.",
      "Game Development Immersive & Phygital Experiences.",
    ],
  },
  {
    id: "partnerships",
    title: "COOLTURAL PARTNERSHIPS",
    color: "#79b82b",
    art: { file: "About-3.png", left: 9.65, top: 5.46, width: 79.7 },
    items: [
      "Celebrity Brand Partnerships Strategy.",
      "Talent Contracting, Management & Direction.",
      "Deal Structuring & Legal Advisory.",
      "Music, Sports, Lifestyle, Gaming & Esports.",
    ],
  },
];

// One service card. The same card is used in the grid and in the lightbox: it scales with its own
// width (everything inside is in cqw), so `className` is all that tells them apart.
function ServiceCard({ service, className = "", ...rest }) {
  const { art } = service;
  return (
    <article className={`svc-card ${className}`} style={{ "--svc-bg": service.color }} {...rest}>
      <div className="svc-card__face">
        <img
          className="svc-card__art"
          src={`${process.env.PUBLIC_URL}/assets/about/${art.file}`}
          alt=""
          draggable={false}
          style={{ left: `${art.left}%`, top: `${art.top}%`, width: `${art.width}%` }}
        />
        <div className="svc-card__panel">
          <h3 className="svc-card__title">{service.title}</h3>
          <ul className="svc-card__list">
            {service.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

function About() {
  const [activePopup, setActivePopup] = useState("who");
  const [activeServiceIndex, setActiveServiceIndex] = useState(0);
  const { isMobile } = useViewport();
  // "Our Reel" plays the same reel, in the same player, as the project modal does
  const reel = CNP_PROJECTS.find((p) => p.id === "cnp");
  const reelSources = isMobile && reel?.vimeoMobile?.length ? reel.vimeoMobile : reel?.vimeoDesktop;
  const reelSrc = reelSources?.[0];
  const lastTransitionRef = useRef(0);
  // index (in SERVICES) of the card open in the lightbox, or null
  const [lightbox, setLightbox] = useState(null);
  // Stepping with the arrows slides the cards sideways: `from` is the index of the one on its way out,
  // `dir` the way they travel (+1 = towards the next card), `n` tells one step from the next. Opening a
  // card from the grid has no `from`, so it keeps the card's usual pop-in.
  const [slide, setSlide] = useState({ from: null, dir: 0, n: 0 });

  useBodyScrollLock(lightbox !== null);

  const openLightbox = (index) => {
    setSlide((s) => ({ from: null, dir: 0, n: s.n }));
    setLightbox(index);
  };

  // previous (-1) / next (+1) card, wrapping round at either end like the project modal's arrows
  const stepLightbox = useCallback((dir) => {
    if (lightbox === null) return;
    setSlide((s) => ({ from: lightbox, dir, n: s.n + 1 }));
    setLightbox((lightbox + dir + SERVICES.length) % SERVICES.length);
  }, [lightbox]);

  useEffect(() => {
    if (lightbox === null) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setLightbox(null);
      else if (e.key === "ArrowLeft") stepLightbox(-1);
      else if (e.key === "ArrowRight") stepLightbox(1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox, stepLightbox]);

  const whoWeAreItems = useMemo(
    () => [
      {
        image: `${process.env.PUBLIC_URL}/assets/about/About-0.png`,
        color: "#5944ff",
      },
    ],
    [],
  );



  const openHero = () => {
    setActivePopup("hero");

  };

  const openWhoWeAre = () => {
    setActivePopup("who");

  };

  const openServices = () => {
    setActiveServiceIndex(0);
    setActivePopup("services");

  };


  return (
    <section id="about" className="about-section">
      <div
        className="about-container"
        style={{ marginBottom: isMobile ? "20px" : "0px" }}
      >
        <div className="about-buttons" style={{ display: "flex", marginTop: "32px" }}>
          <BtnPop
            type="button"
            style={{
              backgroundColor: "#efefef",
              "--btn-fg": "#000000",
              "--btn-bg": "#efefef",
              border: "1px solid #000000",
              color: "#000000",
            }}
            onClick={openWhoWeAre}
            selected={activePopup === "who"}
          >
            <span style={{ width: "100%" }}>ABOUT US</span>
          </BtnPop>
          <BtnPop
            type="button"
            style={{
              backgroundColor: "#efefef",
              "--btn-fg": "#000000",
              "--btn-bg": "#efefef",
              border: "1px solid #000000",
              color: "#000000",
            }}
            onClick={openServices}
            selected={activePopup === "services"}
          >
            <span>SERVICES</span>
          </BtnPop>
          <BtnPop
            type="button"
            style={{
              backgroundColor: "#efefef",
              "--btn-fg": "#000000",
              "--btn-bg": "#efefef",
              border: "1px solid #000000",
              color: "#000000",
            }}
            onClick={openHero}
            selected={activePopup === "hero"}
          >
            Our Reel
          </BtnPop>
        </div>
        <div className="about-content-item">
          {activePopup === "who" && (
            <div className="about-popup-body">
              {whoWeAreItems.map((item) => (
                <article
                  key={item.title}
                  className="about-popup-card"
                  style={{ backgroundColor: item.color }}
                >
                  
                  <div className="about-popup-copy">
                    <p className="about-text-label" style={{ fontFamily: "var(--font-display)" }}>
                      COOLTURE CREATIVE COMPANY
                    </p>
                    <p className="about-text-title">
                      AWAKENING <br></br> HUMAN POTENTIAL
                    </p>
                    <p className="about-text3" >
                      THROUGH CREATIVITY, CULTURE AND TECH
                    </p>

                    <p className="about-text">
                      Through strategy, creativity, technology and cooltural
                      partnerships, we help brands transform cultural context
                      into ideas, campaigns, experiences, platforms and
                      collaborations that move people, shape culture and drive
                      measurable business impact.
                    </p>
                    <p className="about-text">
                      We connect brands with the right stories, celebrities,
                      technologies and communities to build relevance beyond
                      advertising.
                    </p>
                    <p className="about-text" >
                      We are not here to simply follow trends. <span style={{ fontWeight: "600" }}> We are here to
                      awaken the people, ideas and possibilities that move
                      culture forward.</span> 
                    </p>
                  </div>
                  <div style={{ display: "flex", justifyContent: "center", alignItems: "center" }}>
                    <img
                    src={item.image}
                    alt={item.title}
                    className="about-popup-image"
                    loading="lazy"
                  />
                  </div>
                </article>
              ))}
            </div>
          )}

          {activePopup === "services" && (<>
          <div className="about-popup-body servicesHelper" style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "30px", height: "fit-content", marginTop: "30px" }}>
            
            {SERVICES.map((service, index) => (
              <ServiceCard
                key={service.id}
                service={service}
                className="svc-card--grid"
                role="button"
                tabIndex={0}
                aria-label={`${service.title}: open larger`}
                onClick={() => openLightbox(index)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openLightbox(index);
                  }
                }}
              />
            ))}

          </div>
          
          </>)}

          {activePopup === "hero" && (
            <div className="about-popup-body clamp-container" style={{ display: "flex", justifyContent: "flex-start", alignItems: "center", flexDirection: "column", gap: "0px", height: "100%" }}>
              <p className="about-text-number servicesHelper2"  style={{ marginBottom: "10px" }}></p>
              <p className="about-text2 about-hero-text servicesHelper" style={{textAlign: "left", width: "100%"}} >LESS TALK. MORE REPLAY</p>
              <div className="about-video-wrap">
                <VideoPlayer
                  key={reelSrc}
                  src={reelSrc}
                  title={reel?.name}
                  id={reel?.id}
                  contained
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {lightbox !== null && (
        <div
          className="image-lightbox-overlay"
          onClick={() => setLightbox(null)}
        >
        {/* the card, with the project modal's previous / next arrows either side of it, centred on its height.
            The stage is exactly as big as the card, so the X sits in the card's own top-right corner. */}
        <div className="image-lightbox-stage">
          <button
            type="button"
            className="modal__close modal__close--frame"
            onClick={() => setLightbox(null)}
            aria-label="Cerrar"
          >
            <img src={`${process.env.PUBLIC_URL}/assets/icons/close_24dp.svg`} alt="" />
          </button>
          <button
            type="button"
            className="image-lightbox-arrow image-lightbox-arrow--prev"
            onClick={(e) => { e.stopPropagation(); stepLightbox(-1); }}
            aria-label="Anterior"
          >
            <img src={`${process.env.PUBLIC_URL}/assets/icons/arrow_back_white.svg`} alt="" />
          </button>
          {slide.from !== null && (
            // the card being replaced: it slides out on top of the new one's spot, then goes
            <ServiceCard
              key={`out-${slide.n}`}
              service={SERVICES[slide.from]}
              aria-hidden="true"
              className={`svc-card--lightbox svc-card--out-${slide.dir > 0 ? "next" : "prev"}`}
              onAnimationEnd={() => setSlide((s) => ({ ...s, from: null }))}
            />
          )}
          <ServiceCard
            key={SERVICES[lightbox].id}
            service={SERVICES[lightbox]}
            className={`svc-card--lightbox${slide.dir ? ` svc-card--in-${slide.dir > 0 ? "next" : "prev"}` : ""}`}
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="image-lightbox-arrow image-lightbox-arrow--next"
            onClick={(e) => { e.stopPropagation(); stepLightbox(1); }}
            aria-label="Siguiente"
          >
            <img src={`${process.env.PUBLIC_URL}/assets/icons/arrow_back_white.svg`} alt="" style={{ scale: "-1" }} />
          </button>
        </div>
        </div>
      )}
    </section>
  );
}

export default About;

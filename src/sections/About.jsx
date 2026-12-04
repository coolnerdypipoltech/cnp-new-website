import { useMemo, useRef, useState, useEffect } from "react";
import useBodyScrollLock from "../hooks/useBodyScrollLock";
import { useViewport } from "../context/ViewportContext";

import { gsap } from "gsap";
import { CNP_PROJECTS } from "../data";




function BtnPop({ onClick, style, children, selected = false }) {
  const btnRef = useRef(null);
  const circleRef = useRef(null);
  const labelRef = useRef(null);
  const labelHoverRef = useRef(null);
  const tlRef = useRef(null);
  const tweenRef = useRef(null);

  useEffect(() => {
    const btn = btnRef.current;
    const circle = circleRef.current;
    const label = labelRef.current;
    const labelHover = labelHoverRef.current;
    if (!btn || !circle) return;

    const layout = () => {
      const rect = btn.getBoundingClientRect();
      const { width: w, height: h } = rect;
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
    };

    layout();
    window.addEventListener("resize", layout);
    return () => window.removeEventListener("resize", layout);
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

function VideoControls({
  videoWrapRef,
  videoRef,
  isPlaying,
  isMuted,
  volume,
  isFullscreen,
  currentTime,
  duration,
  onTogglePlay,
  onToggleMute,
  onVolumeChange,
  onToggleFullscreen,
  onSeek,
}) {
  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="video-controls" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="video-control-btn"
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </button>

      <button
        type="button"
        className="video-control-btn"
        onClick={onToggleMute}
        aria-label={isMuted || volume === 0 ? "Unmute" : "Mute"}
      >
        {isMuted || volume === 0 ? (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M3.63 3.63a1 1 0 000 1.41L7.29 8.7 7 9H3v6h4l5 5v-6.59l4.18 4.18c-.65.49-1.38.88-2.18 1.11v2.06a8.94 8.94 0 003.52-1.71l1.95 1.95a1 1 0 101.41-1.41L5.05 3.63a1 1 0 00-1.42 0zM19 12c0 .82-.15 1.59-.41 2.31l1.53 1.53c.56-1.17.88-2.48.88-3.84 0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM12 4L9.91 6.09 12 8.18V4z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71 0 3.17-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
          </svg>
        )}
      </button>

      <input
        type="range"
        className="video-volume-slider"
        min="0"
        max="1"
        step="0.05"
        value={isMuted ? 0 : volume}
        onChange={onVolumeChange}
        aria-label="Volume"
      />

      <input
        type="range"
        className="video-progress-slider"
        min="0"
        max={duration || 0}
        step="0.01"
        value={currentTime}
        onChange={onSeek}
        style={{ "--progress": `${progress}%` }}
        aria-label="Seek"
      />

      <button
        type="button"
        className="video-control-btn"
        onClick={onToggleFullscreen}
        aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
      >
        {isFullscreen ? (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
          </svg>
        )}
      </button>
    </div>
  );
}

function About() {
  const [activePopup, setActivePopup] = useState("who");
  const [activeServiceIndex, setActiveServiceIndex] = useState(0);
  const { isMobile } = useViewport();
  const project = CNP_PROJECTS;
  const lastTransitionRef = useRef(0);
  const videoRef = useRef(null);
  const videoWrapRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [lightboxImage, setLightboxImage] = useState(null);

  useBodyScrollLock(Boolean(lightboxImage));

  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setLightboxImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImage]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === videoWrapRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play();
    else video.pause();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !video.muted;
    video.muted = next;
    setIsMuted(next);
  };

  const handleVolumeChange = (e) => {
    const video = videoRef.current;
    if (!video) return;
    const next = parseFloat(e.target.value);
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setIsMuted(next === 0);
  };

  const handleSeek = (e) => {
    const video = videoRef.current;
    if (!video) return;
    const next = parseFloat(e.target.value);
    video.currentTime = next;
    setCurrentTime(next);
  };

  const toggleFullscreen = () => {
    const wrap = videoWrapRef.current;
    if (!wrap) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else wrap.requestFullscreen?.();
  };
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
        <div className="about-buttons" style={{ display: "flex", marginTop: "20px" }}>
          <BtnPop
            type="button"
            style={{
              backgroundColor: "#ffffff",
              "--btn-fg": "#5944FF",
              "--btn-bg": "#ffffff",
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
              backgroundColor: "#ffffff",
              "--btn-fg": "#DA48AC",
              "--btn-bg": "#ffffff",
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
              backgroundColor: "#ffffff",
              "--btn-fg": "#9747FF",
              "--btn-bg": "#ffffff",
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
                    <p className="about-text" style={{ marginBottom: "10px", fontWeight: "800", fontSize: "20px", fontFamily: "var(--font-display)" }}>
                      01 ABOUT US
                    </p>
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
          
          <p className="about-text-number" >02 WHAT WE DO</p>
          <div className="about-popup-body" style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "10px", height: "fit-content", marginTop: "20px" }}>
            
            <img
              src={`${process.env.PUBLIC_URL}/assets/about/About-01.png`}
              alt="about"
              className="about-popup-image-item"
              onClick={() => setLightboxImage(`${process.env.PUBLIC_URL}/assets/about/About-01.png`)}
            />
            <img
              src={`${process.env.PUBLIC_URL}/assets/about/About-02.png`}
              alt="about"
              className="about-popup-image-item"
              onClick={() => setLightboxImage(`${process.env.PUBLIC_URL}/assets/about/About-02.png`)}
            />
            <img
              src={`${process.env.PUBLIC_URL}/assets/about/About-03.png`}
              alt="about"
              className="about-popup-image-item"
              onClick={() => setLightboxImage(`${process.env.PUBLIC_URL}/assets/about/About-03.png`)}
            />
            <img
              src={`${process.env.PUBLIC_URL}/assets/about/About-04.png`}
              alt="about"
              className="about-popup-image-item"
              onClick={() => setLightboxImage(`${process.env.PUBLIC_URL}/assets/about/About-04.png`)}
            />

          </div>
          
          </>)}

          {activePopup === "hero" && (
            <div className="about-popup-body" style={{ display: "flex", justifyContent: "flex-start", alignItems: "center", flexDirection: "column", gap: "0px", height: "100%" }}>
              <p className="about-text-number"  style={{ marginBottom: "10px" }}>03 SELECTED WORK</p>
              <p className="about-text2 about-hero-text" >LESS TALK. MORE REPLAY</p>
              <div className="about-video-wrap" ref={videoWrapRef}>
                <video
                  ref={videoRef}
                  className="about-popup-video"
                  playsInline
                  onClick={togglePlay}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)}
                  onLoadedMetadata={(e) => setDuration(e.target.duration)}
                >
                  <source src={`${process.env.PUBLIC_URL}/assets/videos/VIDEO_WEB.mp4`} type="video/mp4" />
                </video>

                {!isPlaying && (
                  <button
                    type="button"
                    className="video-center-play"
                    onClick={togglePlay}
                    aria-label="Play video"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </button>
                )}

                <VideoControls
                  videoWrapRef={videoWrapRef}
                  videoRef={videoRef}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  volume={volume}
                  isFullscreen={isFullscreen}
                  currentTime={currentTime}
                  duration={duration}
                  onTogglePlay={togglePlay}
                  onToggleMute={toggleMute}
                  onVolumeChange={handleVolumeChange}
                  onToggleFullscreen={toggleFullscreen}
                  onSeek={handleSeek}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {lightboxImage && (
        <div
          className="image-lightbox-overlay"
          onClick={() => setLightboxImage(null)}
        >
        <button
        
          className="modal__close modal__close--outside image-lightbox-close"
          style={{ background: project.bg, width: "110px" }}
          onClick={() => setLightboxImage(null)}
          aria-label="Cerrar"
        >
          <p>Cerrar</p>
        </button>
          <img
            src={lightboxImage}
            alt="about enlarged"
            className="image-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </section>
  );
}

export default About;

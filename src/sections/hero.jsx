// ── HERO ──────────────────────────────────────────────────────────
import React, { useRef, useEffect } from "react";
import SplitText from "../components/SplitText";
import HeroLogo from "../components/HeroLogo";
import ScrollBadge from "../components/ScrollBadge";
import { useViewport } from "../context/ViewportContext";

function Hero() {
  const heroRef = useRef(null);
  const videoRef = useRef(null);
  const { isMobile } = useViewport();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true; // Requisito obligatorio para autoplay en iOS
    video.play().catch((err) => {
      console.warn("Autoplay bloqueado:", err);
    });
  }, [isMobile]); // Re-ejecuta si cambia la fuente del video

  return (
    <section
      ref={heroRef}
      className="section hero"
      id="top"
      style={{
        position: "relative",
        height: "100vh",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        overflow: "hidden",
      }}
      data-screen-label="Hero"
    >
      {/* Background video */}
      
      <video
        ref={videoRef}
        className="hero__bg-video"
        src={isMobile ? `https://file.coolnerdypeople.com/videos/hero/VIDEO_movil.mp4` : `https://file.coolnerdypeople.com/videos/hero/VIDEO_WEB.mp4`}
        autoPlay
        loop
        muted
        playsInline

      />

      <div className="hero__scrim" />
      

      <div className="hero__content">
        <HeroLogo className="hero__logo" />

        
      </div>
      
      <div className="hero__buttons">

      </div>

      <ScrollBadge />
    </section>
  );
}

export default Hero;

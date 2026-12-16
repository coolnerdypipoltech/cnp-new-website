// ── HERO ──────────────────────────────────────────────────────────
import React, { useRef, useEffect, useState } from "react";
import SplitText from "../components/SplitText";
import { useViewport } from "../context/ViewportContext";

function Hero() {
  const heroRef = useRef(null);
  const videoRef = useRef(null);
  const logoRef = useRef(null);
  const [logoVisible, setLogoVisible] = useState(false);
  const { isMobile } = useViewport();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true; // Requisito obligatorio para autoplay en iOS
    video.play().catch((err) => {
      console.warn("Autoplay bloqueado:", err);
    });
  }, [isMobile]); // Re-ejecuta si cambia la fuente del video

  useEffect(() => {
    const logo = logoRef.current;
    if (!logo) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setLogoVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(logo);
    return () => observer.disconnect();
  }, []);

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
        <img
          ref={logoRef}
          src={`${process.env.PUBLIC_URL}/assets/logo/CNP_Brand.png`}
          alt="Nerdy People"
          className={`hero__logo${logoVisible ? " hero__logo--visible" : ""}`}
        />

        
      </div>
      
      <div className="hero__buttons">

      </div>
    </section>
  );
}

export default Hero;

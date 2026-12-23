// ── SERVICES — centred phrase with objects orbiting around it ─────
import React, { useState, useCallback, useEffect, useRef } from "react";
import SplashCursor from "../components/SplashCursor";
import OrbitImages from "../components/OrbitImages";
import GoodreadsEmbed from "../components/GoodreadsEmbed";
import BallRive from "../components/BallRive";
import EmbedPopup from "../components/EmbedPopup";
import YoutubePlaylist, { isPlaylistUrl } from "../components/YoutubePlaylist";
import { useViewport } from "../context/ViewportContext";
import { useNavigate } from 'react-router-dom'
import useBodyScrollLock from "../hooks/useBodyScrollLock";


const PU = process.env.PUBLIC_URL;

const ORBIT_IMAGES = [
  {
    a: `${PU}/assets/orbit/orbit1A.png`,
    b: `${PU}/assets/orbit/orbit1B.png`,
    text: "curated playlist",
  },
  {
    a: `${PU}/assets/orbit/orbit2A.png`,
    b: `${PU}/assets/orbit/orbit2B.png`,
    text: "Gluten free nerds",
  },
  {
    a: `${PU}/assets/orbit/orbit3A.png`,
    b: `${PU}/assets/orbit/orbit3B.png`,
    text: "Feeling lucky?",
  },
  {
    a: `${PU}/assets/orbit/orbit4A.png`,
    b: `${PU}/assets/orbit/orbit4B.png`,
    text: "Infinite TBR",
  },
  {
    a: `${PU}/assets/orbit/orbit5A.png`,
    b: `${PU}/assets/orbit/orbit5B.png`,
    text: "Watch List",
  },
  {
    a: `${PU}/assets/orbit/orbit6A.png`,
    b: `${PU}/assets/orbit/orbit6B.png`,
    text: "Let's play",
  },
];

// "Watch List" popup: what the TV plays. Changing this link is all it takes:
//   one video  -> https://www.youtube.com/embed/VIDEO_ID  (just the player)
//   a playlist -> https://www.youtube.com/embed/videoseries?list=PLAYLIST_ID  (player + list of its videos)
// The playlist used before: list=PLbAFXJC0J5GbfFf6WIaTQ_7ECy92C43Sg
const YOUTUBE_EMBED = "https://www.youtube.com/embed/17_HcR95YBc";
const YOUTUBE_POPUP_CLASS = isPlaylistUrl(YOUTUBE_EMBED)
  ? "embed-popup--youtube"
  : "embed-popup--youtube embed-popup--youtube-single";

const EMBED_IFRAME_STYLE = { borderRadius: "12px", display: "block" };

function Services() {
  const navigate = useNavigate()
  const [ballOpen, setBallOpen] = useState(false);
  const [spotifyOpen, setSpotifyOpen] = useState(false);
  const [goodreadsOpen, setGoodreadsOpen] = useState(false);
  const [youtubeOpen, setYoutubeOpen] = useState(false);
    const [visible, setVisible] = useState(false);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const { isMobile } = useViewport();
  const { isTrueMobile } = useViewport();
  useBodyScrollLock(ballOpen || spotifyOpen || goodreadsOpen || youtubeOpen);
  const sectionRef = useRef(null);
  const orbitSectionRef = useRef(null);

  const openSpotify = useCallback(() => setSpotifyOpen(true), []);
  const closeSpotify = useCallback(() => setSpotifyOpen(false), []);
  const openGoodreads = useCallback(() => setGoodreadsOpen(true), []);
  const closeGoodreads = useCallback(() => setGoodreadsOpen(false), []);
  const openYoutube = useCallback(() => setYoutubeOpen(true), []);
  const closeYoutube = useCallback(() => setYoutubeOpen(false), []);

  // Esc closes the Spotify / Goodreads / YouTube popup
  useEffect(() => {
    if (!spotifyOpen && !goodreadsOpen && !youtubeOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setSpotifyOpen(false);
      setGoodreadsOpen(false);
      setYoutubeOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spotifyOpen, goodreadsOpen, youtubeOpen]);

  const openBall = useCallback(() => setBallOpen(true), []);
  const closeBallModal = useCallback(() => setBallOpen(false), []);

  const handleOrbit3Leave = useCallback(() => {
    // keep visible until click
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);


  const itemSizeHelper = () => {
    let size = 180;
    if (windowWidth < 800) {
      size = 330;
    }else{
      if(windowWidth < 1200){
        size = 250;
      }
    }
    

    return size;
  }

  const radiusXHelper = () => {
    let size = 430;
    if (windowWidth < 700) {
      size = 500;
    }else{
      if(windowWidth < 1200){
        size = 500;
      }
    }

    return size;
  }

  const radiusYHelper = () => {
    let size = 250;
    if (windowWidth < 700) {
      size = 820;
    }else{
      if(windowWidth < 1200){
        size = 
        400;
      }
    }



    return size;
  }


    useEffect(() => {
      const observer = new IntersectionObserver(
        ([entry]) => setVisible(entry.isIntersecting),
        { threshold: 0.1 },
      );
      if (sectionRef.current) observer.observe(sectionRef.current);
      return () => observer.disconnect();
    }, []);


    let widthHelper = window.innerWidth *0.8;
    let heightHelper = window.innerHeight * 0.8;

    if(widthHelper > 800){
      widthHelper = window.innerWidth / 1.5;
    }

    if(heightHelper > 800){
      heightHelper = window.innerHeight / 1.5;
    }

    // phones: no fixed size here, .embed-popup (styles.css) fills the screen
    const embedSize = isMobile ? {} : { width: widthHelper, height: heightHelper };

  return (
    <section
      className="section services"
      id="services"
      data-screen-label="Services"
      ref={sectionRef}
    >
      {visible && !isTrueMobile && <SplashCursor boundsRef={sectionRef} />}

      {/* 8-ball overlay: no card, the ball on the dark backdrop */}
      {ballOpen && (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", position: "fixed", top: 0, left: 0, width: "100vw", height: "100dvh", backgroundColor: "rgba(0, 0, 0, 0.8)", zIndex: 1000 }}>
          <div
            className="ball-container"
            style={{ animation: "ballFadeIn 0.4s ease forwards" }}
          >
            
            <p className="ball-hint">THE 
              <span style={{fontWeight: 800}}> CNP</span> ORACLE</p>
            {/* the X sits right next to the title, at its top-right */}
            <div className="ball-title-row">
              <p className="ball-title">LESS OVERTHINKING. <br></br> MORE SHAKING.</p>
              <button
                className="modal__close modal__close--frame"
                onClick={closeBallModal}
                aria-label="Cerrar"
                
              >
                <img src={`${process.env.PUBLIC_URL}/assets/icons/close_24dp.svg`} alt="" />
              </button>
            </div>
            <p className="ball-hint">Think of a question</p>
            <BallRive />
          </div>
        </div>
      )}




      {/* Spotify playlist popup (orbit item 0) */}
      {spotifyOpen && (
        <EmbedPopup label="Our curated playlist" {...embedSize} onClose={closeSpotify} isSpotify={true}>
          <iframe
            title="Our curated playlist on Spotify"
            src="https://open.spotify.com/embed/playlist/755t8XpD49Mr48HcFJn8qK?utm_source=generator&theme=0&si=a0c91e2e5dcd465f"
            width="100%"
            height="100%"
            frameBorder="0"
            allowFullScreen
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            style={EMBED_IFRAME_STYLE}
          />
        </EmbedPopup>
      )}

      {/* Goodreads bookshelf popup (orbit item 3) */}
      {goodreadsOpen && (
        <EmbedPopup label="Our bookshelf on Goodreads" {...embedSize} onClose={closeGoodreads} isGoodReads={true}>
          <GoodreadsEmbed width="100%" height="100%" />
        </EmbedPopup>
      )}

      {/* Watch List popup (orbit item 4, the TV) */}
      {youtubeOpen && (
        <EmbedPopup label="Our Watch List on YouTube" className={YOUTUBE_POPUP_CLASS} onClose={closeYoutube}>
          <YoutubePlaylist embedUrl={YOUTUBE_EMBED} title="Our Watch List on YouTube" />
        </EmbedPopup>
      )}

      <style>{`
        @keyframes ballFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes ballScaleIn {
          from { transform: scale(0.6); opacity: 0; }
          to   { transform: scale(1);   opacity: 1; }
        }
      `}</style>

      {/* the orbit and the SPARK heading stay mounted behind every popup, the 8-ball included */}
      <div className="services__stage" ref={orbitSectionRef}>
        <OrbitImages
          images={ORBIT_IMAGES}
          shape="ellipse"
          radiusX={radiusXHelper()}
          radiusY={radiusYHelper()}
          rotation={0}
          duration={50}
          itemSize={itemSizeHelper()}
          responsive={true}
          showPath={false}
          itemCallbacks={{
            0: { onHover: openSpotify },
            2: { onHover: openBall, onLeave: handleOrbit3Leave },
            3: { onHover: openGoodreads },
            5: { onHover: () => navigate('/game') },
            4: { onHover: openYoutube }
          }}
          centerContent={
            <div className="services__center">
              <h2 className="horizon services__head reveal">
                Get
                <br />
                Today's
                <br />
                Creative
                <br />
                <span style={{ color: "#00ABFF" }}>SPARK</span>
              </h2>
              {isMobile ? (
                <p className="services__sub reveal">
                  Feed your brain:
                  <br />
                  Tap an object
                </p>
              ) : <p className="services__sub reveal" style={{ fontSize: "12px", marginTop: "0px" }}>
                  Feed your brain: Tap an object

                  
                </p>}
            </div>
          }
        />
      </div>
    </section>
  );
}

export default Services;

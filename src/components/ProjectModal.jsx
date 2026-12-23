// ── CNP project modal + its video player ──────────────────────────
import React, { useRef, useState, useCallback, useEffect } from "react";
import { useViewport } from "../context/ViewportContext";

const ICONS = `${process.env.PUBLIC_URL}/assets/icons`;

// Native <video> player with the site's own control bar, for the MP4 files served from Cloudflare.
// `contained`: the box it sits in has no buttons under it and is always filled (the About reel).
// Mount it with a `key` per source: its state is not reset when `src` changes.
function VideoPlayer({ src, title, onPlayingChange, id, fullModal, contained = false}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [ready, setReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const updatePlaying = (value) => {
    setPlaying(value);
    onPlayingChange?.(value);
  };

  // start right away; a browser that blocks autoplay with sound gets it muted instead
  useEffect(() => {
    const video = videoRef.current;
    video.play().catch((error) => {
      if (error.name !== "NotAllowedError") return;
      video.muted = true;
      video.play().catch(() => {});
    });
  }, []);

  // a video that goes away while playing never fires "pause"
  useEffect(() => () => onPlayingChange?.(false), [onPlayingChange]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const element = document.fullscreenElement || document.webkitFullscreenElement;
      setIsFullscreen(element === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  const toggleMute = () => {
    videoRef.current.muted = !videoRef.current.muted;
  };

  const handleSeek = (e) => {
    const time = Number(e.target.value);
    videoRef.current.currentTime = time;
    setCurrentTime(time);
  };

  const toggleFullscreen = () => {
    const box = containerRef.current;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else if (box.requestFullscreen) {
      box.requestFullscreen().catch(() => {});
    } else if (box.webkitRequestFullscreen) {
      box.webkitRequestFullscreen();
    } else {
      // iPhone Safari can only put the <video> itself in fullscreen, with its own controls
      videoRef.current.webkitEnterFullscreen?.();
    }
  };

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const atBottom = contained || id === "cnp" || isFullscreen; // otherwise it clears the modal's bottom buttons

  return (
    <div className="modal__bg-video">
      <div ref={containerRef} className="vp">
        <video
          ref={videoRef}
          className="vp__video"
          // crop to fill the box when asked to, but always show the whole picture in fullscreen
          style={{ objectFit: !isFullscreen && (contained || fullModal) ? "cover" : "contain" }}
          src={src}
          title={title}
          playsInline
          preload="auto"
          onClick={togglePlay}
          onPlay={() => updatePlaying(true)}
          onPause={() => updatePlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
          onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
          onLoadedData={() => setReady(true)}
          onError={() => setReady(true)}
        />

        <div className="vp__bar" style={{ bottom: atBottom ? 0 : "55px" }}>
          <button type="button" className="vp__btn" onClick={togglePlay} aria-label={playing ? "Pausa" : "Play"}>
            <img src={`${ICONS}/${playing ? "pause_24dp" : "play_arrow_24dp"}.svg`} alt="" />
          </button>

          <input
            type="range"
            className="vp__seek"
            min="0"
            max={duration}
            step="0.1"
            value={currentTime}
            onChange={handleSeek}
            aria-label="Progreso"
            style={{ "--progress": `${progress}%` }}
          />

          <button type="button" className="vp__btn" onClick={toggleMute} aria-label={muted ? "Activar sonido" : "Silenciar"}>
            <img src={`${ICONS}/${muted ? "volume_off" : "volume_icon"}.svg`} alt="" />
          </button>

          <button
            type="button"
            className="vp__btn"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
          >
            <img src={`${ICONS}/${isFullscreen ? "fullscreen_exit" : "fullscreen_icon"}.svg`} alt="" />
          </button>
        </div>

        {!ready && <div className="vp__loading">Loading</div>}
      </div>
    </div>
  );
}

function ProjectModal({ project, onClose }) {
  const [activePanel, setActivePanel] = useState(null);
  const [closing, setClosing] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoIndex, setVideoIndex] = useState(0);
  const { isMobile, isTrueMobile } = useViewport();
  // the data still calls these "vimeo…"; they are MP4 files (or an image, see `cover` below)

  let handlerX = true


  handlerX = !activePanel


  const videoSources =
    isMobile && project?.vimeoMobile?.length
      ? project.vimeoMobile
      : project?.vimeoDesktop;
  const mediaCount = videoSources?.[0]?.trim() ? videoSources.length : 0;

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => onClose(), 320);
  }, [onClose]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [handleClose]);

  useEffect(() => {
    setVideoIndex(0);
  }, [project?.id, isMobile]);

  if (!project) return null;

  // A project can be just a name and a card image until its media exists, so none of these are guaranteed
  const { cover = [], vimeoFill = [] } = project;

  const playerButtonsZIndex = activePanel ? 0 : 200;

  const togglePanel = (panel) => {
    if (activePanel === panel) {
      setActivePanel(null);
    } else {
      setActivePanel(panel);
    }
  };

  // what the info panels show (one panel on desktop, one per tab on mobile)
  const overviewContent = (
    <>
      <span className="eyebrow modal__lab" style={{marginBottom: "14px"}}>Our work</span>
      <p className="modal__desc" style={{ color: "#fff", margin: "0px" }}>
        {project.desc}
      </p>
      <div className="kw-row" style={{ marginTop: "12px" }}>
        {project.keywords?.map((k) => (
          <span
            key={k}
            className="kw"
            style={{
              borderColor: "rgba(255,255,255,0.5)",
              color: "#fff",
            }}
          >
            {k}
          </span>
        ))}
      </div>
    </>
  );
  const servicesContent = (
    <>
      <span className="eyebrow modal__lab">We worked on the</span>
      <ul className="svc-list">
        {project.services?.map((s) => (
          <li key={s} style={{ "--accent": project.accent }}>
            {s}
          </li>
        ))}
      </ul>
    </>
  );
  // the panel's X sits in its top-right corner (see .modal__close--panel)
  const panelClose = (
    <>
    {<button
      className="modal__close modal__close--frame"
      onClick={() => setActivePanel(null)}
      aria-label="Cerrar"
      style={{marginTop: "calc(6 * var(--px))"}}
    >
      <img src={`${process.env.PUBLIC_URL}/assets/icons/close_24dp.svg`} alt="" />
    </button>}
    </>
  );

  return (
    <div
      className={`modal-backdrop${closing ? " modal-backdrop--closing" : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          justifyContent: "space-between",
          position: "absolute",
          width: "90%",
          top: "calc(5dvh - 18 * var(--px))",
          
        }}
      >
        <div style={{ display: "flex", flexDirection: "row", marginTop: "calc(40 * var(--px))", gap: "calc(12 * var(--px))" }}>
          {mediaCount > 1 && (
            <>
              <button
                className="player__buttons "
                style={{
                  background: "#00000050",
                  width: "calc(50 * var(--px))",
                  left: "calc(14 * var(--px))",
                  
                  zIndex: playerButtonsZIndex,
                }}
                onClick={(e) => {
                  setVideoIndex(
                    (prev) =>
                      (prev - 1 + mediaCount) % mediaCount,
                  );
                }}
              >
                <img
                  src={`${process.env.PUBLIC_URL}/assets/icons/arrow_back_white.svg`}
                  alt="Anterior"
                  style={{ width: "calc(32 * var(--px))", height: "calc(32 * var(--px))" }}
                  loading="lazy"
                />
              </button>
              <button
                className="player__buttons"
                style={{
                  background: "#00000050",
                  width: "calc(50 * var(--px))",
                  right: "calc(14 * var(--px))",
                  zIndex: playerButtonsZIndex,
                }}
                onClick={(e) => {
                  setVideoIndex((prev) => (prev + 1) % mediaCount);
                }}
              >
                <img
                  src={`${process.env.PUBLIC_URL}/assets/icons/arrow_back_white.svg`}
                  alt="Siguiente"
                  style={{ width: "calc(32 * var(--px))", height: "calc(32 * var(--px))", scale: "-1" }}
                  loading="lazy"
                />
              </button>
            </>
          )}
        </div>
      </div>

      <div
        className="modal modal--h"
        style={{
          "--p-bg": project.bg,
          "--p-fg": project.fg,
          "--p-accent": project.accent,
          height: project.id === "cnp" && "82dvh",
        }}
      >
        {/* Background video fills entire modal */}
        <div key={project.id} style={{ position: "relative", width: "100%", height: "100%" }}>
          {mediaCount === 0 || cover[videoIndex] === "" ? (
            // an image entry, or nothing to play yet (then the project's card art)
            <img
              loading="lazy"
              src={mediaCount === 0 ? project.cardImg : videoSources[videoIndex]}
              alt={project.name}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          ) : (
            <VideoPlayer
              key={`${project.id}-${isMobile ? "mobile" : "desktop"}-${videoIndex}`}
              src={videoSources[videoIndex]}
              title={`${project.name} video ${videoIndex + 1}`}
              onPlayingChange={setVideoPlaying}
              id={project.id}
              fullModal={vimeoFill[videoIndex]}
            />
          )}
        </div>

        {/* The X sits inside the frame, in its top-right corner (desktop and mobile) */}
        {handlerX && <button
          className="modal__close modal__close--frame"
          onClick={handleClose}
          aria-label="Cerrar 2"
        >
          <img src={`${process.env.PUBLIC_URL}/assets/icons/close_24dp.svg`} alt="" />
        </button> }

        {/* Title overlay — top */}
        <div
          className="modal__title-overlay"
          style={{
            opacity: videoPlaying ? 0 : 1,
            transition: "opacity 400ms ease",
          }}
        >
          <span className="eyebrow">{project.year}</span>
          <h2 className="horizon modal__title">{project.name}</h2>
          <span className="modal__client">{project.videoTitle}</span>
        </div>

        {/* Bottom buttons */}
        {project.id !== "cnp" && (project.desc || project.services?.length) && (
          <div className="modal__btns">
            {!isMobile ? (
              // Desktop: Overview and Services are one tab, side by side in one panel
              <div
                className="modal__btn-wrap"
                onMouseEnter={() => {
                  if (!isTrueMobile) setActivePanel("info");
                }}
                onMouseLeave={() => {
                  if (!isTrueMobile) setActivePanel(null);
                }}
                onClick={() => togglePanel("info")}
              >
                {activePanel === "info" && (
                  <div
                    className="modal__btn-panel"
                    style={{ borderRadius: "16px 16px 0px 0px" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {panelClose}
                    <div className="modal__panel-body modal__panel-body--cols">
                      {project.desc && (
                        <div className="modal__panel-col">{overviewContent}</div>
                      )}
                      {project.services?.length > 0 && (
                        <div className="modal__panel-col">{servicesContent}</div>
                      )}
                    </div>
                  </div>
                )}
                <button
                  className={`modal__bottom-btn${activePanel === "info" ? " is-open" : ""}`}
                  style={{ background: project.bg }}
                >
                  <span>Overview &amp; Services</span>
                  <img className="modal__bottom-btn-arrow" src={`${process.env.PUBLIC_URL}/assets/arrow_drop.svg`} alt="" draggable={false} />
                </button>
              </div>
            ) : (
              <>
                {/* El Brief */}
                <div
                  className="modal__btn-wrap"
                  onMouseEnter={() => {
                    if (!isTrueMobile) setActivePanel("brief");
                  }}
                  onMouseLeave={() => {
                    if (!isTrueMobile) setActivePanel(null);
                  }}
                  onClick={() => togglePanel("brief")}
                >
                  {activePanel === "brief" && (
                    <div
                      className="modal__btn-panel"
                      style={{ borderRadius: "0px 16px 0px 0px" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {panelClose}
                      <div className="modal__panel-body">{overviewContent}</div>
                    </div>
                  )}
                  <button
                    className={`modal__bottom-btn${activePanel === "brief" ? " is-open" : ""}`}
                    style={{ background: project.bg }}
                  >
                    <span>Overview</span>
                    <img className="modal__bottom-btn-arrow" src={`${process.env.PUBLIC_URL}/assets/arrow_drop.svg`} alt="" draggable={false} />
                  </button>
                </div>

                {/* Services */}
                <div
                  className="modal__btn-wrap"
                  onMouseEnter={() => {
                    if (!isTrueMobile) setActivePanel("services");
                  }}
                  onMouseLeave={() => {
                    if (!isTrueMobile) setActivePanel(null);
                  }}
                  onClick={() => togglePanel("services")}
                >
                  {activePanel === "services" && (
                    <div
                      className="modal__btn-panel"
                      style={{ left: "-45dvw" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {panelClose}
                      <div className="modal__panel-body">{servicesContent}</div>
                    </div>
                  )}
                  <button
                    className={`modal__bottom-btn${activePanel === "services" ? " is-open" : ""}`}
                    style={{ background: project.bg }}
                  >
                    <span>Services</span>
                    <img className="modal__bottom-btn-arrow" src={`${process.env.PUBLIC_URL}/assets/arrow_drop.svg`} alt="" draggable={false} />
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export { VideoPlayer };
export default ProjectModal;

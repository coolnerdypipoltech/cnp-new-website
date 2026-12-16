// ── COLLABS: grid of project cards → ProjectModal ─────────────────
import React, { useState, useEffect, useRef, useCallback } from "react";

import { CNP_PROJECTS } from "../data";
import ProjectModal from "../components/ProjectModal";

// the CNP reel (first entry) plays in About, it is not a collab card
const PROJECTS = CNP_PROJECTS.filter((p) => p.id !== "cnp");

function Proyectos() {
  const [openId, setOpenId] = useState(null);
  const [inView, setInView] = useState(false);
  const gridRef = useRef(null);
  const audioRef = useRef(null);
  const active = PROJECTS.find((p) => p.id === openId);

  useEffect(() => {
    const audio = new Audio(`${process.env.PUBLIC_URL}/assets/audio/sound2.mp3`);
    audio.volume = 0.2;
    audioRef.current = audio;
  }, []);

  const playClick = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }, []);

  // the cards rise in once, the first time the grid scrolls into view
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setInView(true);
        io.disconnect();
      },
      { threshold: 0.12 },
    );
    io.observe(grid);
    return () => io.disconnect();
  }, []);

  return (
    <section
      className="section proyectos"
      id="proyectos"
      data-screen-label="Proyectos"
    >
      <div className="wrap proy__inner">
        <header className="proy__head">
          <h2 className="horizon proy__title">The Coollabs</h2>
          <p className="proy__sub">
            The <mark className="proy__mark">brands</mark> we team up with. The
            things we make happen.
          </p>
        </header>

        <ul
          ref={gridRef}
          className={`proy-grid${inView ? " is-in" : ""}`}
        >
          {PROJECTS.map((project, i) => (
            <li key={project.id} style={{ "--i": i }}>
              <button
                type="button"
                className="proy-card"
                aria-label={`${project.cardTitle} ${project.cardBy}`.trim()}
                onClick={() => {
                  playClick();
                  setOpenId(project.id);
                }}
              >
                {/* resting art underneath; the full-colour art fades in over it on hover / focus */}
                <span className="proy-card__art">
                  <img
                    className="proy-card__img proy-card__img--base"
                    src={project.cardBase || project.cardImg}
                    alt=""
                    width="902"
                    height="949"
                    loading="lazy"
                    decoding="async"
                    draggable="false"
                  />
                  {project.cardBase && (
                    <img
                      className="proy-card__img proy-card__img--hover"
                      src={project.cardImg}
                      alt=""
                      width="902"
                      height="949"
                      loading="lazy"
                      decoding="async"
                      draggable="false"
                    />
                  )}
                </span>
                <span className="proy-card__text">
                  {project.cardTitle && (
                    <span className="proy-card__title">{project.cardTitle}</span>
                  )}
                  <span className="proy-card__by">{project.cardBy}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {active && (
        <ProjectModal
          key={active.id}
          project={active}
          onClose={() => {
            setOpenId(null);
            playClick();
          }}
        />
      )}
    </section>
  );
}

export default Proyectos;

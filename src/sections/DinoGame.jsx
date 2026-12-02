import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { GAME_TITLE } from "../game/config";
import { GameEngine } from "../game/engine";
import leaderboard from "../game/leaderboard";
import {
  GameOverScreen,
  NameEntry,
  PauseScreen,
  ScoresScreen,
  TitleScreen,
} from "../game/ui/ArcadePanels";
import "./DinoGame.css";

const JUMP_KEYS = new Set(["Space", "ArrowUp", "KeyW"]);
const isTypingTarget = (t) =>
  t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
const isButtonTarget = (t) => t && (t.tagName === "BUTTON" || t.tagName === "A");

/**
 * Endless runner (Geometry Dash style) rendered on a canvas.
 *
 *   src/game/*          engine, simulation, level generator, leaderboard
 *   src/game/ui/*       arcade panels (title, pause, game over, name entry, scores)
 *
 * This component only wires the DOM (layout, input, overlays) to the engine.
 */
export default function DinoGame() {
  const navigate = useNavigate();
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);

  // menu | playing | paused | dying | gameover | entry | scores
  const [phase, setPhase] = useState("menu");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const [entries, setEntries] = useState([]);
  const [result, setResult] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const [scoresFromRun, setScoresFromRun] = useState(false);
  const scoresFromRunRef = useRef(scoresFromRun);
  scoresFromRunRef.current = scoresFromRun;
  const [portrait, setPortrait] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [touch] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches,
  );

  const best = entries.length ? entries[0].score : 0;

  // ---- engine lifecycle ----------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    let alive = true;

    const engine = new GameEngine(canvas, {
      touch,
      reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      onState: (s) => {
        if (!alive) return;
        if (s === "playing" || s === "countdown") setPhase("playing");
        else if (s === "paused") setPhase("paused");
        else if (s === "dead") setPhase("dying");
        else if (s === "menu") setPhase("menu");
      },
      onGameOver: async (res) => {
        if (!alive) return;
        setResult(res);
        setSavedId(null);
        const top = await leaderboard.getTop();
        if (!alive) return;
        setEntries(top);
        engine.setBest(top[0]?.score ?? 0);
        const qualifies = await leaderboard.qualifies(res.score);
        if (!alive) return;
        setPhase(qualifies ? "entry" : "gameover");
      },
    });
    engineRef.current = engine;

    const fit = () => {
      const r = stage.getBoundingClientRect();
      if (!r.width) return;
      engine.resize(r.width, r.height, window.devicePixelRatio || 1);
      // every UI size is in `em`, so one font-size scales the whole overlay
      stage.style.fontSize = `${Math.max(9, r.width / 80)}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);

    leaderboard.getTop().then((top) => {
      if (!alive) return;
      setEntries(top);
      engine.setBest(top[0]?.score ?? 0);
    });

    return () => {
      alive = false;
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, [touch]);

  // ---- portrait phones: suggest rotating -----------------------------------
  useEffect(() => {
    const mq = window.matchMedia?.("(orientation: portrait) and (max-width: 700px)");
    if (!mq) return undefined;
    const on = () => setPortrait(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  // ---- actions -------------------------------------------------------------
  const refreshScores = useCallback(async () => {
    const top = await leaderboard.getTop();
    setEntries(top);
    engineRef.current?.setBest(top[0]?.score ?? 0);
    return top;
  }, []);

  const play = useCallback(() => {
    document.activeElement?.blur?.();
    engineRef.current?.start();
  }, []);

  const toMenu = useCallback(() => {
    engineRef.current?.toMenu();
    setPhase("menu");
  }, []);

  const exit = useCallback(() => navigate("/"), [navigate]);

  const openScores = useCallback(
    async (fromRun) => {
      await refreshScores();
      setScoresFromRun(fromRun);
      setPhase("scores");
    },
    [refreshScores],
  );

  const submitName = useCallback(
    async (name) => {
      const { entry, entries: top } = await leaderboard.submit(name, result.score);
      setEntries(top);
      setSavedId(entry.id);
      engineRef.current?.setBest(top[0]?.score ?? 0);
      setScoresFromRun(true);
      setPhase("scores");
    },
    [result],
  );

  const skipEntry = useCallback(() => setPhase("gameover"), []);

  // ---- input ---------------------------------------------------------------
  useEffect(() => {
    const stage = stageRef.current;

    const onKeyDown = (e) => {
      const engine = engineRef.current;
      if (!engine || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const ph = phaseRef.current;

      if (ph === "playing") {
        if (JUMP_KEYS.has(e.code)) {
          e.preventDefault();
          if (!e.repeat) engine.press("key");
        } else if (!e.repeat && (e.code === "Escape" || e.code === "KeyP")) {
          e.preventDefault();
          engine.pause();
        }
        return;
      }
      if (e.repeat) return;
      const go = e.code === "Space" || e.code === "Enter";
      // a focused button already handles Space/Enter itself
      if (go && isButtonTarget(e.target)) return;

      if (ph === "menu" && go) {
        e.preventDefault();
        play();
      } else if (ph === "paused" && (go || e.code === "Escape" || e.code === "KeyP")) {
        e.preventDefault();
        engine.resume();
      } else if (ph === "gameover") {
        if (go) {
          e.preventDefault();
          play();
        } else if (e.code === "Escape") toMenu();
      } else if (ph === "scores") {
        if (go) {
          e.preventDefault();
          play();
        } else if (e.code === "Escape") {
          if (scoresFromRunRef.current) toMenu();
          else setPhase("menu");
        }
      }
    };

    const onKeyUp = (e) => {
      if (JUMP_KEYS.has(e.code)) {
        engineRef.current?.release("key");
        if (phaseRef.current === "playing") e.preventDefault();
      }
    };

    const onPointerDown = (e) => {
      if (phaseRef.current !== "playing") return;
      if (e.button !== undefined && e.button > 0) return;
      if (e.target.closest?.("[data-ui]")) return;
      e.preventDefault();
      engineRef.current?.press(`ptr${e.pointerId}`);
    };
    const onPointerUp = (e) => engineRef.current?.release(`ptr${e.pointerId}`);
    const onContextMenu = (e) => e.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    stage.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    stage.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      stage.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      stage.removeEventListener("contextmenu", onContextMenu);
    };
  }, [play, toMenu]);

  // ---- render --------------------------------------------------------------
  const prospectiveRank =
    result && phase === "entry"
      ? entries.filter((e) => e.score >= result.score).length + 1
      : null;

  return (
    <div className="dg-root">
      <div className="dg-stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          className="dg-canvas"
          role="img"
          aria-label={`${GAME_TITLE} game`}
        />
        <div className="dg-crt" aria-hidden="true" />

        {phase === "playing" && (
          <button
            type="button"
            className="dg-pause"
            data-ui
            aria-label="Pause"
            onClick={() => engineRef.current?.pause()}
          >
            <span />
            <span />
          </button>
        )}

        {phase === "menu" && (
          <TitleScreen
            best={best}
            touch={touch}
            onPlay={play}
            onScores={() => openScores(false)}
            onExit={exit}
          />
        )}
        {phase === "paused" && (
          <PauseScreen onResume={() => engineRef.current?.resume()} onMenu={toMenu} />
        )}
        {phase === "gameover" && result && (
          <GameOverScreen
            result={result}
            best={best}
            onRetry={play}
            onScores={() => openScores(true)}
            onMenu={toMenu}
          />
        )}
        {phase === "entry" && result && (
          <NameEntry
            score={result.score}
            rank={prospectiveRank}
            onSubmit={submitName}
            onSkip={skipEntry}
          />
        )}
        {phase === "scores" && (
          <ScoresScreen
            entries={entries}
            highlightId={savedId}
            fromRun={scoresFromRun}
            onPlay={play}
            onBack={scoresFromRun ? toMenu : () => setPhase("menu")}
          />
        )}
      </div>

      {portrait && !rotateDismissed && (
        <div className="dg-rotate">
          <div className="dg-rotate__icon" aria-hidden="true" />
          <p>ROTATE YOUR DEVICE</p>
          <button type="button" className="dg-link" onClick={() => setRotateDismissed(true)}>
            PLAY ANYWAY
          </button>
        </div>
      )}
    </div>
  );
}

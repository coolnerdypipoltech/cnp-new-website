import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { GAME_TITLE, reviveCost } from "../game/config";
import { GameEngine } from "../game/engine";
import leaderboard from "../game/leaderboard";
import stats from "../game/stats";
import {
  ContinueScreen,
  GameOverScreen,
  IconButton,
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
/** Phases where the canvas HUD (score, stage, best) is on screen, so the pause button sits next to it. */
const HUD_PHASES = new Set(["playing", "paused", "dying", "continue", "gameover", "entry"]);
/** The player's sound choice (music and effects), kept between visits. */
const SOUND_KEY = "cnp-dash-sound";
const readSound = () => {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true; // storage blocked
  }
};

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

  // menu | playing | paused | dying | continue | gameover | entry | scores
  const [phase, setPhase] = useState("menu");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const [entries, setEntries] = useState([]);
  const [boardDown, setBoardDown] = useState(false); // the last load of the leaderboard failed
  const [result, setResult] = useState(null);
  const resultRef = useRef(null);
  const finishRef = useRef(null); // "the run is really over": leaderboard check, then entry / game over
  const busyRef = useRef(false); // a revive / end-run click is being handled
  const [offerCost, setOfferCost] = useState(0); // what the revive on offer costs
  const [savedId, setSavedId] = useState(null);
  const [totalCoins, setTotalCoins] = useState(0); // lifetime, across runs
  const [scoresFromRun, setScoresFromRun] = useState(false);
  const scoresFromRunRef = useRef(scoresFromRun);
  scoresFromRunRef.current = scoresFromRun;
  const [portrait, setPortrait] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [sound, setSound] = useState(readSound);
  const [touch] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches,
  );

  const best = entries.length ? entries[0].score : 0;

  // the board lives on a server: null when it can't be read (what we had stays)
  const loadTop = useCallback(async () => {
    try {
      const top = await leaderboard.getTop();
      setBoardDown(false);
      setEntries(top);
      engineRef.current?.setBest(top[0]?.score ?? 0);
      return top;
    } catch {
      setBoardDown(true);
      return null;
    }
  }, []);

  // ---- engine lifecycle ----------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    let alive = true;

    const engine = new GameEngine(canvas, {
      touch,
      sound: readSound(),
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
        resultRef.current = res;
        setResult(res);
        setSavedId(null);
        // Bank the coins this run found since the last time (after a revive the
        // same run goes on, and its earlier coins are already in the total).
        const total = await stats.addCoins(res.coins - engine.bankedRun);
        if (!alive) return;
        setTotalCoins(total);
        engine.bankCoins(total, res.coins);
        // can the player afford to go on? then offer it before the run is final
        const cost = engine.reviveCost();
        if (total >= cost) {
          setOfferCost(cost);
          setPhase("continue");
          return;
        }
        await finish(res);
      },
    });
    engineRef.current = engine;

    async function finish(res) {
      const [top, qualifies] = await Promise.all([
        loadTop(),
        leaderboard.qualifies(res.score).catch(() => false),
      ]);
      if (!alive) return;
      // without a leaderboard there is nowhere to save a name: plain game over
      setPhase(top && qualifies ? "entry" : "gameover");
    }
    finishRef.current = finish;

    const fit = () => {
      const r = stage.getBoundingClientRect();
      if (!r.width) return;
      engine.resize(r.width, r.height, window.devicePixelRatio || 1);
      // the overlay is sized in --u (one Figma px at the 1280 px design width)
      stage.style.setProperty("--u", `${r.width / 1280}px`);
      stage.style.fontSize = `${Math.max(9, r.width / 80)}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);

    loadTop();
    stats.getTotalCoins().then((n) => {
      if (!alive) return;
      setTotalCoins(n);
      engine.setTotalCoins(n);
    });

    return () => {
      alive = false;
      ro.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, [touch, loadTop]);

  useEffect(() => {
    engineRef.current?.setHud(phase !== "scores");
  }, [phase]);

  useEffect(() => {
    engineRef.current?.setSound(sound);
  }, [sound]);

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
  const play = useCallback(() => {
    document.activeElement?.blur?.();
    engineRef.current?.start();
  }, []);

  const toMenu = useCallback(() => {
    engineRef.current?.toMenu();
    setPhase("menu");
  }, []);

  const exit = useCallback(() => navigate("/"), [navigate]);

  const chooseSound = useCallback((on) => {
    setSound(on);
    try {
      window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {
      // storage blocked: the choice lasts for this visit
    }
  }, []);

  // show the table at once, with what we have, and refresh it underneath
  const openScores = useCallback(
    (fromRun) => {
      setScoresFromRun(fromRun);
      setPhase("scores");
      loadTop();
    },
    [loadTop],
  );

  // these two let a failed save throw: the name panel shows it and stays
  const submitName = useCallback(
    async (name) => {
      const { entry, entries: top } = await leaderboard.submit(name, result.score);
      setBoardDown(false);
      setEntries(top);
      setSavedId(entry.id);
      engineRef.current?.setBest(top[0]?.score ?? 0);
      setScoresFromRun(true);
      setPhase("scores");
    },
    [result],
  );

  const skipEntry = useCallback(() => setPhase("gameover"), []);

  // "play again" / "exit game" on the name panel: a name that was typed is saved first
  const saveTyped = useCallback(
    async (name) => {
      if (!name) return;
      const { entries: top } = await leaderboard.submit(name, result.score);
      setEntries(top);
      engineRef.current?.setBest(top[0]?.score ?? 0);
    },
    [result],
  );
  const retryEntry = useCallback(
    async (name) => {
      await saveTyped(name);
      play();
    },
    [saveTyped, play],
  );
  const exitEntry = useCallback(
    async (name) => {
      await saveTyped(name);
      exit();
    },
    [saveTyped, exit],
  );

  // ---- "continue?": spend coins to come back where you crashed ---------------
  const endRun = useCallback(async () => {
    if (phaseRef.current !== "continue" || busyRef.current) return;
    busyRef.current = true;
    try {
      await finishRef.current?.(resultRef.current);
    } finally {
      busyRef.current = false;
    }
  }, []);

  const revive = useCallback(async () => {
    const engine = engineRef.current;
    // only ever charge for a revive that can happen
    if (!engine || engine.state !== "dead" || phaseRef.current !== "continue" || busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      const { ok, total } = await stats.spendCoins(engine.reviveCost());
      setTotalCoins(total);
      engine.bankCoins(total);
      // the engine's state change takes the phase back to "playing"
      if (!(ok && engine.revive())) await finishRef.current?.(resultRef.current);
    } finally {
      busyRef.current = false;
    }
  }, []);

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

        {HUD_PHASES.has(phase) && (
          <IconButton
            icon="pause"
            className="dg-pause"
            label={phase === "paused" ? "Resume" : "Pause"}
            disabled={phase !== "playing" && phase !== "paused"}
            onClick={() =>
              phase === "paused" ? engineRef.current?.resume() : engineRef.current?.pause()
            }
          />
        )}

        {phase === "menu" && (
          <TitleScreen
            leader={entries[0]}
            totalCoins={totalCoins}
            sound={sound}
            onSound={chooseSound}
            onPlay={play}
            onScores={() => openScores(false)}
            onExit={exit}
          />
        )}
        {phase === "paused" && (
          <PauseScreen
            onResume={() => engineRef.current?.resume()}
            onMenu={toMenu}
            sound={sound}
            onToggleSound={() => chooseSound(!sound)}
            onExit={exit}
          />
        )}
        {phase === "continue" && result && (
          <ContinueScreen
            result={result}
            cost={offerCost}
            wallet={totalCoins}
            onRevive={revive}
            onEnd={endRun}
          />
        )}
        {phase === "gameover" && result && (
          <GameOverScreen
            result={result}
            offline={boardDown}
            best={best}
            totalCoins={totalCoins}
            reviveCost={reviveCost(0)}
            onRetry={play}
            onScores={() => openScores(true)}
            onMenu={toMenu}
          />
        )}
        {phase === "entry" && result && (
          <NameEntry
            score={result.score}
            result={result}
            rank={prospectiveRank}
            onSubmit={submitName}
            onSkip={skipEntry}
            onRetry={retryEntry}
            onExit={exitEntry}
          />
        )}
        {phase === "scores" && (
          <ScoresScreen
            entries={entries}
            offline={boardDown}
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

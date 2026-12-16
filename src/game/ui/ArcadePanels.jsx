import React, { useCallback, useEffect, useRef, useState } from "react";

import { GAME_TITLE } from "../config";
import { NAME_MAX, MAX_ENTRIES, sanitizeName } from "../leaderboard";

/**
 * The game's overlay panels, built from the Figma file (title, high scores,
 * pause, new high score / game over). Every size is in `--u` (= 1 Figma px at
 * the 1280 px design width), set on the stage by DinoGame.jsx, see DinoGame.css.
 */

/** The "continue?" buttons stay dead for this long, so a player still hammering jump can't buy a revive by accident. */
const ARM_MS = 900;

const asset = (path) => `${process.env.PUBLIC_URL}/assets/${path}`;

export const pad6 = (n) => String(Math.max(0, Math.floor(n || 0))).padStart(6, "0");

export function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}TH`;
  return `${n}${["TH", "ST", "ND", "RD"][n % 10] || "TH"}`;
}

/** Everything the player can type while entering a name (spaces kept so the caret behaves). */
const typing = (s) =>
  String(s)
    .toUpperCase()
    .replace(/[^A-Z0-9 ._-]/g, "")
    .slice(0, NAME_MAX);

/**
 * Dimmed backdrop + centred panel. `data-ui` keeps taps here from counting as "jump".
 * `corner` is whatever sits in the screen's top-left / top-right (back arrow, wallet).
 */
function Overlay({ children, label, variant, corner }) {
  return (
    <div className="dg-overlay" data-ui>
      {corner}
      <div
        className={`dg-panel dg-panel--${variant}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        {children}
      </div>
    </div>
  );
}

/** Round icon button from the design (the arrow is baked into the svg). */
export function IconButton({ icon, label, onClick, className = "", disabled = false }) {
  return (
    <button
      type="button"
      className={`dg-icon ${className}`}
      data-ui
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      <img src={asset(`game/${icon}.svg`)} alt="" draggable="false" />
    </button>
  );
}

const BackButton = ({ label, onClick }) => (
  <div className="dg-corner">
    <IconButton icon="back" label={label} onClick={onClick} />
  </div>
);

/** Pill button. `tone` picks the colour from the design. */
function Button({ tone, children, onClick, disabled, autoFocus, armed = true, wide = false }) {
  return (
    <button
      type="button"
      className={`dg-btn dg-btn--${tone}${wide ? " dg-btn--wide" : ""}${armed ? "" : " is-arming"}`}
      onClick={onClick}
      disabled={disabled}
      aria-disabled={!armed || undefined}
      autoFocus={autoFocus}
    >
      {children}
    </button>
  );
}

const Coin = ({ small = false }) => (
  <span className={`dg-coin${small ? " dg-coin--sm" : ""}`} aria-hidden="true" />
);

/** One "LABEL: value" line of the result block. */
function Stat({ label, value, hl = false }) {
  return (
    <p className="dg-stat">
      <span>{label}</span>
      <b className={hl ? "is-hl" : undefined}>{value}</b>
    </p>
  );
}

/** How the final score was made: distance, coins, stage. */
function Breakdown({ result, extra }) {
  if (!result) return null;
  return (
    <div className="dg-stats">
      <Stat label="DISTANCE:" value={pad6(result.distanceScore)} />
      {result.coins > 0 && <Stat label="COINS:" value={`${result.coins} × 10`} />}
      {extra}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function TitleScreen({ leader, totalCoins, onPlay, onScores, onExit }) {
  const corner = (
    <>
      <BackButton label="Exit game" onClick={onExit} />
      {totalCoins > 0 && (
        <p className="dg-wallet" title="Coins buy revives">
          <span>Coins</span>
          <b>
            <Coin small />
            {Number(totalCoins).toLocaleString("en-US")}
          </b>
        </p>
      )}
    </>
  );
  return (
    <Overlay label={GAME_TITLE} variant="title" corner={corner}>
      <img
        className="dg-logo"
        src={asset("logo/CNP_Brand.png")}
        alt="Cool Nerdy People"
        draggable="false"
      />
      <p className="dg-lede">
        <b>Tap or Click </b> to boost, dodge obstacles, and beat your record.
      </p>
      <Button tone="purple" onClick={onPlay} autoFocus>
        play
      </Button>
      <Button tone="acid" onClick={onScores}>
        high score
      </Button>
      <p className="dg-leader">
        <span>
          <span className="dg-caps">First place</span>: {leader ? leader.name : "- - - -"}
        </span>
        <span>{pad6(leader ? leader.score : 0)}</span>
      </p>
    </Overlay>
  );
}

export function PauseScreen({ onResume, onMenu }) {
  return (
    <Overlay label="Paused" variant="pause">
      <h2 className="dg-h2">paused</h2>
      <div className="dg-stack">
        <Button tone="lime" onClick={onResume} autoFocus>
          resume
        </Button>
        <Button tone="black" onClick={onMenu}>
          quit to menu
        </Button>
      </div>
    </Overlay>
  );
}

/**
 * "CONTINUE?": spend coins to bring the player back where it crashed.
 * Enter revives, Escape gives up (Space does nothing on purpose).
 */
export function ContinueScreen({ result, cost, wallet, onRevive, onEnd }) {
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => {
      armedRef.current = true;
      setArmed(true);
    }, ARM_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || !armedRef.current) return;
      if (e.code === "Enter") {
        e.preventDefault();
        onRevive();
      } else if (e.code === "Escape") {
        e.preventDefault();
        onEnd();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRevive, onEnd]);

  const used = result.revives || 0;
  return (
    <Overlay label="Continue?" variant="result">
      <div className="dg-hero">
        <h2 className="dg-h2 dg-h2--acid">continue?</h2>
        <p className="dg-score">{pad6(result.score)}</p>
      </div>
      <div className="dg-stats">
        <Stat label="STAGE" value={result.stage + 1} />
        {used > 0 && <Stat label="REVIVES USED:" value={used} />}
        <Stat
          label="IN YOUR WALLET:"
          value={
            <>
              <Coin small />
              {wallet}
            </>
          }
        />
      </div>
      <div className="dg-stack">
        <Button tone="lime" onClick={() => armed && onRevive()} armed={armed}>
          revive
          <Coin small />
          {cost}
        </Button>
        <Button tone="purple" onClick={() => armed && onEnd()} armed={armed}>
          end run
        </Button>
      </div>
    </Overlay>
  );
}

/** The run is over and it did not make the table (or the player skipped the name). */
export function GameOverScreen({
  result,
  best,
  totalCoins,
  reviveCost,
  onRetry,
  onScores,
  onMenu,
}) {
  return (
    <Overlay label="Game over" variant="result">
      <div className="dg-hero">
        <h2 className="dg-h2 dg-h2--bad">game over</h2>
        <p className="dg-score">{pad6(result.score)}</p>
      </div>
      <Breakdown
        result={result}
        extra={
          <>
            <Stat label="STAGE" value={result.stage + 1} />
            <Stat label="BEST:" value={pad6(best)} hl />
          </>
        }
      />
      <p className="dg-note">
        <Coin small />
        {Number(totalCoins).toLocaleString("en-US")} in your wallet
        {reviveCost > totalCoins ? ` · a revive costs ${reviveCost}` : ""}
      </p>
      <div className="dg-row-btns">
        <Button tone="lime" onClick={onRetry} autoFocus>
          retry
        </Button>
        <Button tone="purple" onClick={onScores}>
          high score
        </Button>
        <Button tone="pink" onClick={onMenu}>
          menu
        </Button>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------------------

/** Arcade-style "enter your name" panel. A hidden real <input> does the typing. */
export function NameEntry({ score, result, rank, onSubmit, onSkip, onRetry }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const valid = sanitizeName(name).length > 0;
  const caret = Math.min(name.length, NAME_MAX - 1);

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    await onSubmit(name);
  };

  // "retry" keeps a typed name (nobody types one to throw it away), then goes again
  const retry = async () => {
    if (busy) return;
    setBusy(true);
    await onRetry(valid ? name : "");
  };

  return (
    <Overlay label="New high score" variant="entry">
      <div className="dg-hero">
        <div className="dg-headline">
          <img className="dg-sparkle" src={asset("game/sparkle.svg")} alt="" draggable="false" />
          <h2 className="dg-h2 dg-h2--acid">New high score</h2>
          <img className="dg-sparkle" src={asset("game/sparkle.svg")} alt="" draggable="false" />
        </div>
        <p className="dg-score dg-score--xl">{pad6(score)}</p>
      </div>
      <Breakdown
        result={result}
        extra={rank ? <Stat label="YOU ARE" value={ordinal(rank)} hl /> : null}
      />
      <div className="dg-field">
        <label className="dg-label" htmlFor="dg-name">
          ENTER YOUR NAME
        </label>
        <div className="dg-slots" onClick={() => inputRef.current?.focus()}>
          {Array.from({ length: NAME_MAX }, (_, i) => (
            <span
              key={i}
              className={`dg-slot${i === caret && name.length < NAME_MAX ? " is-caret" : ""}`}
            >
              {name[i] || " "}
            </span>
          ))}
          <input
            id="dg-name"
            ref={inputRef}
            className="dg-slots__input"
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck="false"
            enterKeyHint="done"
            onChange={(e) => setName(typing(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              } else if (e.key === "Escape") {
                onSkip();
              }
            }}
          />
        </div>
      </div>
      <div className="dg-row-btns">
        <Button tone="lime" onClick={submit} disabled={!valid || busy}>
          save score
        </Button>
        <Button tone="purple" onClick={onSkip} disabled={busy}>
          skip
        </Button>
        <Button tone="pink" onClick={retry} disabled={busy}>
          retry
        </Button>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------------------

/** The rows scroll (nine fit); the design's thin scrollbar is drawn by hand next to them. */
function ScoreTable({ rows, highlightId }) {
  const listRef = useRef(null);
  const [bar, setBar] = useState(null); // { h, top } as fractions of the track, null = nothing to scroll

  const sync = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight <= clientHeight + 1) {
      setBar(null);
      return;
    }
    setBar({ h: clientHeight / scrollHeight, top: scrollTop / scrollHeight });
  }, []);

  // bring the score that was just saved into view
  useEffect(() => {
    const el = listRef.current;
    const me = el?.querySelector("[data-me]");
    if (el && me) {
      const above = me.offsetTop < el.scrollTop;
      const below = me.offsetTop + me.offsetHeight > el.scrollTop + el.clientHeight;
      if (above || below) el.scrollTop = me.offsetTop - (el.clientHeight - me.offsetHeight) / 2;
    }
    sync();
  }, [highlightId, rows.length, sync]);

  return (
    <div className="dg-list">
      <ol
        className="dg-table"
        ref={listRef}
        onScroll={sync}
        tabIndex={0}
        aria-label="High scores"
      >
        {rows.map((e, i) => {
          const me = e && e.id === highlightId;
          return (
            <li
              key={e ? e.id : `empty-${i}`}
              className={`dg-tr${me ? " is-me" : ""}${e ? "" : " is-empty"}`}
              data-me={me ? "" : undefined}
            >
              <span className="dg-tr__rank">{i + 1}</span>
              <span className="dg-tr__name">{e ? e.name : "-  -  -  -"}</span>
              <span className="dg-tr__pts">{e ? pad6(e.score) : "000000"}</span>
            </li>
          );
        })}
      </ol>
      {bar && (
        <div className="dg-scrollbar" aria-hidden="true">
          <i style={{ height: `${bar.h * 100}%`, top: `${bar.top * 100}%` }} />
        </div>
      )}
    </div>
  );
}

export function ScoresScreen({ entries, highlightId, fromRun, onPlay, onBack }) {
  const rows = Array.from({ length: Math.max(MAX_ENTRIES, entries.length) }, (_, i) => entries[i] || null);
  return (
    <Overlay
      label="High scores"
      variant="scores"
      corner={<BackButton label={fromRun ? "Back to menu" : "Back"} onClick={onBack} />}
    >
      <h2 className="dg-h1">high scores</h2>
      <ScoreTable rows={rows} highlightId={highlightId} />
      <div className="dg-row-btns">
        <Button tone="lime" onClick={onPlay} autoFocus wide>
          {fromRun ? "play again" : "play"}
        </Button>
        <Button tone="dark" onClick={onBack} wide>
          {fromRun ? "menu" : "back"}
        </Button>
      </div>
    </Overlay>
  );
}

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
    <div className={`dg-overlay dg-overlay--${variant}`} data-ui>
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

/**
 * Round icon button from the design (the icon is baked into the svg; `children`
 * are extra layers on it).
 */
export function IconButton({ icon, label, onClick, className = "", disabled = false, children }) {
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
      {children}
    </button>
  );
}

/** Outlined pill. `tone` picks the colour of its ring from the design. */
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

/** The game's coin, the same picture as in the level and the HUD. */
const Coin = () => (
  <img className="dg-coin" src={`${process.env.PUBLIC_URL}/game/coin.webp`} alt="" draggable="false" />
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
      <Stat label="DISTANCE:" value={result.distanceScore.toLocaleString("en-US")} />
      {result.coins > 0 && <Stat label="COINS:" value={`${result.coins} X 10`} />}
      {extra}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function TitleScreen({ leader, totalCoins, sound, onSound, onPlay, onScores, onExit }) {
  // what sits on the screen around the card
  const corner = (
    <>
      <div className="dg-corner">
        <IconButton icon="back" label="Exit game" onClick={onExit} />
        {/* one button: its picture says whether the sound is on */}
        <IconButton
          icon={sound ? "sound-circle" : "mute"}
          className="dg-sound"
          label={sound ? "Turn sound off" : "Turn sound on"}
          onClick={() => onSound(!sound)}
        >
          {sound && <img className="dg-speaker" src={asset("game/speaker.svg")} alt="" draggable="false" />}
        </IconButton>
      </div>
      {totalCoins > 0 && (
        <p className="dg-wallet" title="Coins buy revives">
          <span>Coins</span>
          <b>
            <Coin />
            {Number(totalCoins).toLocaleString("en-US")}
          </b>
        </p>
      )}
      <p className="dg-leader">
        <span>First place: {leader ? leader.name : "- - - -"}</span>
        <span>{pad6(leader ? leader.score : 0)}</span>
      </p>
    </>
  );
  return (
    <Overlay label={GAME_TITLE} variant="title" corner={corner}>
      <img
        className="dg-logo"
        src={asset("game/logo-cool.svg")}
        alt="Cool Nerdy People"
        draggable="false"
      />
      <p className="dg-lede">
        <b>Tap or Click </b> to boost, dodge obstacles, and beat your record.
      </p>
      <Button tone="lime" onClick={onPlay} autoFocus>
        PLAY NOW!
      </Button>
      <Button tone="pink" onClick={onScores}>
        LEADERBOARD
      </Button>
    </Overlay>
  );
}

export function PauseScreen({ onResume, onMenu, sound, onToggleSound, onExit }) {
  return (
    <Overlay label="Paused" variant="pause">
      <h2 className="dg-h2">PAUSED</h2>
      <div className="dg-stack">
        <Button tone="lime" onClick={onResume} autoFocus>
          CONTINUE
        </Button>
        <Button tone="pink" onClick={onMenu}>
          MAIN MENU
        </Button>
        <Button tone="violet" onClick={onToggleSound}>
          {sound ? "SOUND ON" : "SOUND OFF"}
        </Button>
        <Button tone="lilac" onClick={onExit}>
          EXIT GAME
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
        <h2 className="dg-h2">CONTINUE?</h2>
        <p className="dg-score">{result.score.toLocaleString("en-US")}</p>
      </div>
      <div className="dg-stats">
        <Stat label="STAGE:" value={result.stage + 1} />
        {used > 0 && <Stat label="REVIVES USED:" value={used} />}
        <Stat
          label="IN YOUR WALLET:"
          value={
            <>
              <Coin />
              {wallet}
            </>
          }
        />
      </div>
      <div className="dg-stack">
        <Button tone="lime" onClick={() => armed && onRevive()} armed={armed}>
          REVIVE
          <Coin />
          {cost}
        </Button>
        <Button tone="pink" onClick={() => armed && onEnd()} armed={armed}>
          END RUN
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
  offline = false,
}) {
  return (
    <Overlay label="Game over" variant="result">
      <div className="dg-hero">
        <h2 className="dg-h2 dg-h2--bad">GAME OVER</h2>
        <p className="dg-score">{result.score.toLocaleString("en-US")}</p>
      </div>
      <Breakdown
        result={result}
        extra={
          <>
            <Stat label="STAGE:" value={result.stage + 1} />
            <Stat label="BEST:" value={best.toLocaleString("en-US")} hl />
          </>
        }
      />
      <p className="dg-note">
        <Coin />
        {Number(totalCoins).toLocaleString("en-US")} in your wallet
        {reviveCost > totalCoins ? ` · a revive costs ${reviveCost}` : ""}
      </p>
      {offline && (
        <p className="dg-note" role="status">
          Couldn't reach the leaderboard
        </p>
      )}
      <div className="dg-row-btns">
        <Button tone="lime" onClick={onRetry} autoFocus>
          RETRY
        </Button>
        <Button tone="pink" onClick={onScores}>
          HIGH SCORE
        </Button>
        <Button tone="lilac" onClick={onMenu}>
          MENU
        </Button>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------------------

/** Arcade-style "enter your name" panel. A hidden real <input> does the typing. */
export function NameEntry({ score, result, rank, onSubmit, onSkip, onRetry, onExit }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // why the last save failed
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const valid = sanitizeName(name).length > 0;
  const caret = Math.min(name.length, NAME_MAX - 1);

  const failed = (err) => {
    const why =
      err?.status === 429 ? "Too many tries, wait a few seconds." : "Couldn't save your score.";
    setError(`${why} Play again or Exit skips saving.`);
    setBusy(false);
  };

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name);
    } catch (err) {
      failed(err);
    }
  };

  // "play again" and "exit game" keep a typed name (nobody types one to throw it
  // away), except after a failed save: then they leave without trying again
  const leave = async (go) => {
    if (busy) return;
    setBusy(true);
    try {
      await go(valid && !error ? name : "");
    } catch (err) {
      failed(err);
    }
  };

  return (
    <Overlay label="New high score" variant="entry">
      <div className="dg-hero">
        <div className="dg-headline">
          <img className="dg-sparkle" src={asset("game/sparkle.svg")} alt="" draggable="false" />
          <h2 className="dg-h2">New high score</h2>
          <img className="dg-sparkle" src={asset("game/sparkle.svg")} alt="" draggable="false" />
        </div>
        <p className="dg-score">{score.toLocaleString("en-US")}</p>
      </div>
      {result && (
        <div className="dg-stats">
          <Stat label="DISTANCE:" value={result.distanceScore.toLocaleString("en-US")} />
          {result.coins > 0 && <Stat label="COINS:" value={`${result.coins} X 10`} />}
          {rank && <Stat label="YOUR RANK:" value={ordinal(rank)} hl />}
        </div>
      )}
      <div className="dg-field">
        <label className="dg-label" htmlFor="dg-name">
          PLAYER NAME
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
              } else if (e.key === "Escape" && !busy) {
                // not mid-save: it would still land and pull up the table later
                onSkip();
              }
            }}
          />
        </div>
      </div>
      <div className="dg-row-btns">
        <Button tone="lime" onClick={submit} disabled={!valid || busy}>
          SAVE
        </Button>
        <Button tone="pink" onClick={() => leave(onRetry)} disabled={busy}>
          PLAY AGAIN
        </Button>
        <Button tone="lilac" onClick={() => leave(onExit)} disabled={busy}>
          EXIT GAME
        </Button>
      </div>
      {error && (
        <p className="dg-note dg-alert" role="alert">
          {error}
        </p>
      )}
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

export function ScoresScreen({ entries, offline = false, highlightId, fromRun, onPlay, onBack }) {
  const rows = Array.from({ length: Math.max(MAX_ENTRIES, entries.length) }, (_, i) => entries[i] || null);
  return (
    <Overlay label="High scores" variant="scores">
      <div>
        <h2 className="dg-h2">LEADERBOARD</h2>
        <p className="dg-sub" role={offline ? "status" : undefined}>
          {offline ? (
            "Couldn't load the leaderboard. Try again later."
          ) : (
            <>
              Can you claim the <b>#1 SPOT</b>?
            </>
          )}
        </p>
      </div>
      <ScoreTable rows={rows} highlightId={highlightId} />
      <div className="dg-row-btns">
        <Button tone="lime" onClick={onPlay} autoFocus wide>
          {fromRun ? "PLAY AGAIN" : "PLAY NOW!"}
        </Button>
        <Button tone="pink" onClick={onBack} wide>
          MAIN MENU
        </Button>
      </div>
    </Overlay>
  );
}

import React, { useEffect, useRef, useState } from "react";

import { GAME_TITLE, REVIVE_BASE, REVIVE_MAX, REVIVE_STEP } from "../config";
import { MAX_ENTRIES, NAME_MAX, sanitizeName } from "../leaderboard";

/** The "continue?" buttons stay dead for this long, so a player still hammering jump can't buy a revive by accident. */
const ARM_MS = 900;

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

/** Dark overlay + centred panel. `data-ui` keeps taps here from counting as "jump". */
function Overlay({ children, label }) {
  return (
    <div className="dg-overlay" data-ui>
      <div className="dg-panel" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Gold coin icon + number, e.g. the lifetime total. */
function CoinCount({ n, label = "COINS" }) {
  return (
    <p className="dg-coins">
      <span className="dg-coin" aria-hidden="true" />
      <b>{Number(n || 0).toLocaleString("en-US")}</b> {label}
    </p>
  );
}

/** "DISTANCE 001240 + 12 COINS × 10" — how the final score was made. */
function Breakdown({ result }) {
  if (!result) return null;
  return (
    <p className="dg-breakdown">
      DISTANCE <b>{pad6(result.distanceScore)}</b> + <span className="dg-coin" aria-hidden="true" />
      <b>{result.coins}</b> × 10
    </p>
  );
}

export function TitleScreen({ best, totalCoins, touch, onPlay, onScores, onExit }) {
  return (
    <Overlay label={GAME_TITLE}>
      <h1 className="dg-title">{GAME_TITLE}</h1>
      <p className="dg-sub">ENDLESS RUNNER · JUMP · FLY · HOVER</p>
      {best > 0 && (
        <p className="dg-best">
          BEST <b>{pad6(best)}</b>
        </p>
      )}
      {totalCoins > 0 && <CoinCount n={totalCoins} />}
      <div className="dg-actions dg-actions--col">
        <button className="dg-btn dg-btn--big" onClick={onPlay} autoFocus>
          PLAY
        </button>
        <button className="dg-btn dg-btn--ghost" onClick={onScores}>
          HIGH SCORES
        </button>
        <button className="dg-link" onClick={onExit}>
          ← EXIT
        </button>
      </div>
      <p className="dg-help">
        {touch ? "TAP" : "SPACE / CLICK"} = JUMP · HOLD = FLY · TAP = HOVER
      </p>
      <p className="dg-help dg-help--tight">
        COINS BUY REVIVES · {REVIVE_BASE} THE FIRST, +{REVIVE_STEP} EACH, MAX {REVIVE_MAX}
      </p>
    </Overlay>
  );
}

export function PauseScreen({ onResume, onMenu }) {
  return (
    <Overlay label="Paused">
      <h2 className="dg-heading">PAUSED</h2>
      <div className="dg-actions dg-actions--col">
        <button className="dg-btn dg-btn--big" onClick={onResume} autoFocus>
          RESUME
        </button>
        <button className="dg-btn dg-btn--ghost" onClick={onMenu}>
          QUIT TO MENU
        </button>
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
    <Overlay label="Continue?">
      <h2 className="dg-heading">CONTINUE?</h2>
      <p className="dg-score-big">{pad6(result.score)}</p>
      <Breakdown result={result} />
      <p className="dg-sub">
        STAGE {result.stage + 1}
        {used > 0 ? ` · ${used} REVIVE${used > 1 ? "S" : ""} USED` : ""}
      </p>
      <CoinCount n={wallet} label="IN YOUR WALLET" />
      <div className="dg-actions dg-actions--col">
        <button
          type="button"
          className={`dg-btn dg-btn--big dg-btn--buy${armed ? "" : " is-arming"}`}
          aria-disabled={!armed}
          onClick={() => armed && onRevive()}
        >
          REVIVE <span className="dg-coin dg-coin--btn" aria-hidden="true" />
          {cost}
        </button>
        <button type="button" className="dg-link" onClick={() => armed && onEnd()}>
          END RUN
        </button>
      </div>
      <p className="dg-help">ENTER = REVIVE · ESC = END RUN</p>
    </Overlay>
  );
}

export function GameOverScreen({
  result,
  best,
  totalCoins,
  reviveCost,
  onRetry,
  onScores,
  onMenu,
}) {
  const isBest = result.score > 0 && result.score >= best;
  return (
    <Overlay label="Game over">
      <h2 className="dg-heading dg-heading--bad">GAME OVER</h2>
      <p className="dg-score-big">{pad6(result.score)}</p>
      <Breakdown result={result} />
      <p className="dg-sub">
        STAGE {result.stage + 1}
        {isBest ? " · NEW BEST!" : ` · BEST ${pad6(best)}`}
      </p>
      <CoinCount n={totalCoins} label="COINS IN TOTAL" />
      {reviveCost > totalCoins && (
        <p className="dg-help dg-help--tight">
          A REVIVE COSTS {reviveCost} · {reviveCost - totalCoins} MORE TO GO
        </p>
      )}
      <div className="dg-actions dg-actions--col">
        <button className="dg-btn dg-btn--big" onClick={onRetry} autoFocus>
          RETRY
        </button>
        <button className="dg-btn dg-btn--ghost" onClick={onScores}>
          HIGH SCORES
        </button>
        <button className="dg-link" onClick={onMenu}>
          MENU
        </button>
      </div>
    </Overlay>
  );
}

// ---------------------------------------------------------------------------

/** Arcade-style "enter your initials" panel. A hidden real <input> does the typing. */
export function NameEntry({ score, result, rank, onSubmit, onSkip }) {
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

  return (
    <Overlay label="New high score">
      <p className="dg-kicker dg-blink">★ NEW HIGH SCORE ★</p>
      <p className="dg-score-big">{pad6(score)}</p>
      <Breakdown result={result} />
      {rank && (
        <p className="dg-sub">
          YOU ARE <b className="dg-hl">{ordinal(rank)}</b>
        </p>
      )}
      <label className="dg-label" htmlFor="dg-name">
        ENTER YOUR NAME
      </label>
      <div className="dg-slots" onClick={() => inputRef.current?.focus()}>
        {Array.from({ length: NAME_MAX }, (_, i) => (
          <span
            key={i}
            className={`dg-slot${i === caret && name.length < NAME_MAX ? " is-caret" : ""}`}
          >
            {name[i] || " "}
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
      <div className="dg-actions">
        <button className="dg-btn dg-btn--big" onClick={submit} disabled={!valid || busy}>
          SAVE SCORE
        </button>
        <button className="dg-link" onClick={onSkip}>
          SKIP
        </button>
      </div>
      <p className="dg-help">TYPE A NAME · ENTER TO SAVE</p>
    </Overlay>
  );
}

// ---------------------------------------------------------------------------

export function ScoresScreen({ entries, highlightId, fromRun, onPlay, onBack }) {
  const rows = Array.from({ length: MAX_ENTRIES }, (_, i) => entries[i] || null);
  return (
    <Overlay label="High scores">
      <h2 className="dg-heading">HIGH SCORES</h2>
      <ol className="dg-table">
        {rows.map((e, i) => (
          <li
            key={e ? e.id : `empty-${i}`}
            className={`dg-row dg-row--${Math.min(i + 1, 4)}${e && e.id === highlightId ? " is-me" : ""}${e ? "" : " is-empty"}`}
          >
            <span className="dg-row__rank">{ordinal(i + 1)}</span>
            <span className="dg-row__name">{e ? e.name : "- - - -"}</span>
            <span className="dg-row__pts">{e ? pad6(e.score) : "000000"}</span>
          </li>
        ))}
      </ol>
      <div className="dg-actions">
        <button className="dg-btn" onClick={onPlay} autoFocus>
          {fromRun ? "PLAY AGAIN" : "PLAY"}
        </button>
        <button className="dg-btn dg-btn--ghost" onClick={onBack}>
          {fromRun ? "MENU" : "BACK"}
        </button>
      </div>
    </Overlay>
  );
}

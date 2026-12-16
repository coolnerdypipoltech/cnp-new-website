// ── The 8-ball overlay's ball: a Rive animation and its DARE! button ──
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  useRive,
  useStateMachineInput,
  Layout,
  Fit,
  Alignment,
  RuntimeLoader,
} from "@rive-app/react-canvas";
import riveWasm from "@rive-app/canvas/rive.wasm";
import riveFallbackWasm from "@rive-app/canvas/rive_fallback.wasm";

// the runtime's WASM ships with the site instead of coming from a public CDN
RuntimeLoader.setWasmUrl(riveWasm);
RuntimeLoader.setWasmFallbackUrl(riveFallbackWasm);

const PU = process.env.PUBLIC_URL;
const LAYOUT = new Layout({ fit: Fit.Contain, alignment: Alignment.Center });

const STATE_MACHINE = "State Machine 1";
const FLIP = "Click_Trigger";

// One flip in the .riv: the ball spins, shows one of its answers for a few
// seconds, then fades back to "ask a question". The state machine reports a
// state change at each of those three steps and ignores the trigger until it
// is back, so the controls wait for the third one.
const STEPS_PER_FLIP = 3;
const FLIP_TIMEOUT = 9000; // ms, in case a step is never reported

// We don't want the spin (the first ~1.6 s of the file's timeline: shake and
// flip), so right after the trigger the state machine is stepped through that
// time at once and the answer shows straight away. Small steps, so it goes
// through the same transitions it would in real time.
const SPIN = 1.6; // seconds of the timeline to skip
const SPIN_STEP = 0.05;

function skipSpin(rive) {
  // advanceAndReportChanges is internal to the runtime; if an update ever drops
  // it the spin just plays
  if (typeof rive?.advanceAndReportChanges !== "function") return;
  for (let t = 0; t < SPIN; t += SPIN_STEP) rive.advanceAndReportChanges(SPIN_STEP);
}

function BallRive() {
  const [busy, setBusy] = useState(false);
  const steps = useRef(-1); // state changes since the flip started (-1: none running)
  const timeout = useRef(0);

  const done = useCallback(() => {
    clearTimeout(timeout.current);
    steps.current = -1;
    setBusy(false);
  }, []);

  const { rive, RiveComponent } = useRive({
    src: `${PU}/assets/bola8.riv`,
    stateMachine: STATE_MACHINE,
    autoplay: true,
    layout: LAYOUT,
    // flips are fired from here (the ball or DARE!), not by the file's own
    // click listener, so the screen always knows when one is running
    shouldDisableRiveListeners: true,
    onStateChange: () => {
      if (steps.current < 0) return;
      steps.current += 1;
      if (steps.current >= STEPS_PER_FLIP) done();
    },
  });
  const flipInput = useStateMachineInput(rive, STATE_MACHINE, FLIP);

  const flip = useCallback(() => {
    if (steps.current >= 0 || !flipInput) return; // already flipping
    steps.current = 0;
    setBusy(true);
    timeout.current = setTimeout(done, FLIP_TIMEOUT);
    flipInput.fire();
    skipSpin(rive);
  }, [rive, flipInput, done]);

  useEffect(() => () => clearTimeout(timeout.current), []);

  return (
    <>
      <div className="breathing-ani ball-stage">
        <div className="ball-rive" onClick={flip}>
          {/* a still picture holds the spot while the Rive file downloads
              (and stays there if it never arrives) */}
          {!rive && (
            <img
              className="ball-rive__poster"
              src={`${PU}/assets/bola8_blank.png`}
              alt=""
              draggable={false}
            />
          )}
          <RiveComponent className="ball-rive__stage" role="img" aria-label="8ball" />
        </div>
      </div>

    </>
  );
}

export default BallRive;

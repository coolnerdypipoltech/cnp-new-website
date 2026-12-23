// ── SCROLL DOWN seal — the words turn around the CNP sparkle, at the foot of the hero ──
// A button: it takes you to the next section.
import React from "react";
import "./ScrollBadge.css";

const SPARKLE = `${process.env.PUBLIC_URL}/assets/icons/CNP_Star_1.svg`;

// ── the words around the circle ──
// Each letter is its own <text>, turned to its place. Do not go back to <textPath> + textLength:
// Safari ignores textLength there and the words only get 3/4 of the way round.
const R = 39;         // radius the letters stand on (viewBox units)
const SIZE = 11;      // letter size, same units
const WORDS = "SCROLL DOWN • SCROLL DOWN • ";
// width of each character in Montserrat SemiBold, in em
const EM = { S: 0.629, C: 0.718, R: 0.731, O: 0.842, L: 0.599, D: 0.826, W: 1.144, N: 0.81, "•": 0.335, " ": 0.276 };

const AROUND = 2 * Math.PI * R;
const widths = [...WORDS].map((c) => EM[c] * SIZE);
const air = (AROUND - widths.reduce((sum, w) => sum + w, 0)) / WORDS.length; // shared by all, so it closes
const LETTERS = [...WORDS]
  .map((char, i) => {
    const before = widths.slice(0, i).reduce((sum, w) => sum + w + air, 0);
    // the middle of the letter, in degrees from the top; the words start on the left
    return { char, angle: ((before + widths[i] / 2) / AROUND) * 360 - 90 };
  })
  .filter(({ char }) => char !== " ");

function ScrollBadge({ targetId = "about" }) {
  const scrollOn = () => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });

  return (
    <button type="button" className="scroll-badge" onClick={scrollOn} aria-label="Scroll down">
      <svg className="scroll-badge__ring" viewBox="0 0 100 100" aria-hidden="true">
        {LETTERS.map(({ char, angle }) => (
          <text key={angle} x="50" y={50 - R} textAnchor="middle" fontSize={SIZE} transform={`rotate(${angle} 50 50)`}>
            {char}
          </text>
        ))}
      </svg>
      <img className="scroll-badge__sparkle" src={SPARKLE} alt="" />
    </button>
  );
}

export default ScrollBadge;

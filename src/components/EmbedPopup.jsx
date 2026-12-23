// ── Popup frame for the embedded players of Services (Spotify, Goodreads, YouTube) ──
import React from "react";

// The embed fills the frame and the X sits inside its top-right corner
// (.modal__close--frame). A click on the dark backdrop closes it as well.
// width / height are optional: without them the size comes from .embed-popup
// (plus `className`, when a popup brings its own sizing, like the Watch List).
function EmbedPopup({ label, width, height, className, onClose, children, isSpotify, isGoodReads }) {
  return (
    <div
      className="spotify-popup-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        className={className ? `embed-popup ${className}` : "embed-popup"}
        style={width && height ? { width, height } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
        <button
          className={`modal__close modal__close--frame${isSpotify ? " spotifyHelper" : ""}`}
          onClick={onClose}
          aria-label="Cerrar"
          style={{background: isSpotify && "#1f1f1f", top: isGoodReads && "calc(10 * var(--px))", width: isGoodReads && "calc(35 * var(--px))", height: isGoodReads && "calc(35 * var(--px))"}}
        >
          <img src={`${process.env.PUBLIC_URL}/assets/icons/close_24dp.svg`} alt="" />
        </button>
      </div>
    </div>
  );
}

export default EmbedPopup;

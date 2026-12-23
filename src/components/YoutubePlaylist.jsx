// ── Watch List: the YouTube player; a playlist gets its videos listed underneath ──
// No API key needed: the player itself (IFrame API) tells which videos the playlist has,
// and YouTube's oEmbed endpoint gives each one's title and channel. Change the playlist
// in the embed URL and this list follows. The link of a single video has no list: then only
// the player is shown.
import React, { useEffect, useMemo, useRef, useState } from "react";

// ── YouTube IFrame API, loaded once for the whole page ──
let apiPromise = null;
function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === "function") previous();
        resolve(window.YT);
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        apiPromise = null; // blocked or offline: the next opening tries again
        script.remove();
        reject(new Error("YouTube IFrame API did not load"));
      };
      document.head.appendChild(script);
    });
  }
  return apiPromise;
}

// ── title + channel of one video, remembered while the page is open ──
const metaCache = new Map();
function fetchMeta(id) {
  if (!metaCache.has(id)) {
    const url = `https://www.youtube.com/watch?v=${id}`;
    metaCache.set(
      id,
      fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => (json ? { title: json.title, author: json.author_name } : null))
        .catch(() => null)
        .then((meta) => {
          if (!meta) metaCache.delete(id); // let a later opening retry
          return meta;
        })
    );
  }
  return metaCache.get(id);
}

const SKELETON_ROWS = [0, 1, 2, 3];
const GIVE_UP_AFTER_MS = 10000;

// a playlist link carries ?list=…, the link of one video does not
export const isPlaylistUrl = (url) => /[?&]list=/.test(url);

function YoutubePlaylist({ embedUrl, title }) {
  const isPlaylist = isPlaylistUrl(embedUrl);
  const iframeRef = useRef(null);
  const playerRef = useRef(null);
  const listRef = useRef(null);
  const [ids, setIds] = useState(null); // null: still loading, []: nothing to show
  const [meta, setMeta] = useState({});
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);

  // the user's embed + our parameters.
  // playsinline: on an iPhone the video plays inside the popup, not in the full-screen player
  // that would hide the list. A playlist also needs what the IFrame API talks to it with.
  const src = useMemo(() => {
    const params = ["playsinline=1"];
    if (isPlaylist) params.push("enablejsapi=1", `origin=${encodeURIComponent(window.location.origin)}`);
    return `${embedUrl}${embedUrl.includes("?") ? "&" : "?"}${params.join("&")}`;
  }, [embedUrl, isPlaylist]);

  // connect to the player already on the page and read the playlist from it
  useEffect(() => {
    if (!isPlaylist) return undefined;
    let cancelled = false;
    const giveUp = setTimeout(() => setIds((prev) => (prev === null ? [] : prev)), GIVE_UP_AFTER_MS);

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !iframeRef.current) return;
        const read = () => {
          const player = playerRef.current;
          if (cancelled || !player || typeof player.getPlaylist !== "function") return;
          const list = player.getPlaylist();
          if (list && list.length) {
            setIds((prev) => (prev && prev.join() === list.join() ? prev : list));
          }
          const index = player.getPlaylistIndex();
          if (index >= 0) setCurrent(index);
        };
        playerRef.current = new YT.Player(iframeRef.current, {
          events: {
            onReady: read,
            onStateChange: (e) => {
              read();
              setPlaying(e.data === YT.PlayerState.PLAYING);
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) setIds([]);
      });

    return () => {
      cancelled = true;
      clearTimeout(giveUp);
      playerRef.current = null;
    };
  }, [isPlaylist]);

  // titles and channels, filled in as they arrive
  useEffect(() => {
    if (!ids) return undefined;
    let cancelled = false;
    ids.forEach((id) => {
      fetchMeta(id).then((m) => {
        if (!cancelled && m) setMeta((prev) => (prev[id] ? prev : { ...prev, [id]: m }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ids]);

  // keep the playing video in view when the playlist moves on by itself
  useEffect(() => {
    const list = listRef.current;
    const row = list && list.children[current];
    if (!row) return;
    if (row.offsetTop < list.scrollTop) {
      list.scrollTo({ top: row.offsetTop - 4, behavior: "smooth" });
    } else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: row.offsetTop + row.offsetHeight - list.clientHeight + 4, behavior: "smooth" });
    }
  }, [current, ids]);

  const play = (index) => {
    const player = playerRef.current;
    if (!player || typeof player.playVideoAt !== "function") return;
    player.playVideoAt(index);
    setCurrent(index);
  };

  // one video, a blocked API or an empty playlist: only the player stays
  const showList = isPlaylist && (ids === null || ids.length > 0);

  return (
    <div className="yt-playlist">
      <div className="yt-playlist__player">
        <iframe
          ref={iframeRef}
          title={title}
          src={src}
          frameBorder="0"
          allowFullScreen
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>

      {showList && (
        <div className="yt-playlist__panel">
          <div className="yt-playlist__head">
            <span className="yt-playlist__label">Watch List</span>
            {ids && <span className="yt-playlist__count">{ids.length} videos</span>}
          </div>

          <ol className="yt-playlist__list" ref={listRef} aria-label="Videos in this playlist">
            {ids === null
              ? SKELETON_ROWS.map((n) => (
                  <li key={n} className="yt-item yt-item--skeleton" aria-hidden="true">
                    <span className="yt-item__thumb" />
                    <span className="yt-item__text">
                      <span className="yt-item__bar" />
                      <span className="yt-item__bar yt-item__bar--short" />
                    </span>
                  </li>
                ))
              : ids.map((id, i) => {
                  const info = meta[id];
                  const isCurrent = i === current;
                  return (
                    <li key={`${id}-${i}`}>
                      <button
                        type="button"
                        className={`yt-item${isCurrent ? " is-current" : ""}`}
                        onClick={() => play(i)}
                        aria-current={isCurrent ? "true" : undefined}
                      >
                        <span className="yt-item__num" aria-hidden="true">
                          {isCurrent ? (
                            <span className={`yt-eq${playing ? " is-playing" : ""}`}>
                              <i />
                              <i />
                              <i />
                            </span>
                          ) : (
                            i + 1
                          )}
                        </span>
                        <img
                          className="yt-item__thumb"
                          src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`}
                          alt=""
                          loading="lazy"
                        />
                        <span className="yt-item__text">
                          <span className="yt-item__title">{info ? info.title : `Video ${i + 1}`}</span>
                          {info && <span className="yt-item__by">{info.author}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
          </ol>
        </div>
      )}
    </div>
  );
}

export default YoutubePlaylist;

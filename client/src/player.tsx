import { useCallback, useEffect, useRef, useState } from "react";
import {
Captions, ChevronLeft, Gauge, Loader2, Maximize, Pause, PictureInPicture2,
Play, RotateCcw, RotateCw, Server, SkipForward, Volume2, VolumeX, X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";

type Detail = ApiResponse<typeof api, "getTitle">;
export type PlaySource = Detail["sources"][number];

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function Player(props: {
  detail: Detail;
  startPosition: number;
  lowData: boolean;
  hasNext: boolean;
  onNext: () => void;
  onClose: () => void;
}) {
  const { detail } = props;
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const lastSave = useRef(0);
  const triedRef = useRef<Set<number>>(new Set());

  const initialSource = Math.max(
    0,
    props.lowData ? detail.sources.findIndex((s) => s.lowData) : 0,
  );
  const [sourceIdx, setSourceIdx] = useState(initialSource === -1 ? 0 : initialSource);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [time, setTime] = useState(props.startPosition);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const [menu, setMenu] = useState<"none" | "server" | "speed" | "subs" | "audio">("none");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subsOn, setSubsOn] = useState(false);
  const [audioTracks, setAudioTracks] = useState<string[]>([]);
  const source = detail.sources[sourceIdx];

  const saveProgress = useCallback(
    (logHistory = false) => {
      const v = videoRef.current;
      if (!v || !Number.isFinite(v.duration) || v.duration === 0) return;
      void api.saveProgress({
        title: detail.title,
        position: v.currentTime,
        duration: v.duration,
        episodeLabel: null,
        logHistory,
      }).catch(() => undefined);
    },
    [detail.title],
  );

  // Load source (MP4 direct; HLS via native support where available)
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !source) return;
    setBuffering(true);
    setError(null);
    if (source.format === "hls" && !v.canPlayType("application/vnd.apple.mpegurl")) {
      setError("This HLS stream needs a browser with native HLS support (Safari). MP4 sources play everywhere.");
      setBuffering(false);
      return;
    }
    const resumeAt = time > 5 ? time : props.startPosition;
    v.src = source.url;
    const onMeta = () => {
      if (resumeAt > 5 && resumeAt < v.duration - 10) v.currentTime = resumeAt;
      v.playbackRate = speed;
      void v.play().catch(() => setPlaying(false));
      const tracks = (v as unknown as { audioTracks?: ArrayLike<{ label?: string; language?: string }> }).audioTracks;
      if (tracks && tracks.length > 1) {
        setAudioTracks(Array.from({ length: tracks.length }, (_, i) => tracks[i]?.label || tracks[i]?.language || `Audio ${i + 1}`));
      }
    };
    v.addEventListener("loadedmetadata", onMeta, { once: true });
    return () => v.removeEventListener("loadedmetadata", onMeta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceIdx]);

  // Subtitles: convert Archive SRT to WebVTT in-browser
  useEffect(() => {
    const v = videoRef.current;
    const sub = detail.subtitles[0];
    if (!v || !sub || !subsOn) return;
    let objectUrl: string | null = null;
    let trackEl: HTMLTrackElement | null = null;
    void fetch(sub.url)
      .then((r) => r.text())
      .then((srt) => {
        const vtt = "WEBVTT\n\n" + srt.replace(/\r+/g, "").replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
        objectUrl = URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
        trackEl = document.createElement("track");
        trackEl.kind = "subtitles";
        trackEl.label = sub.label;
        trackEl.src = objectUrl;
        trackEl.default = true;
        v.appendChild(trackEl);
        if (v.textTracks[0]) v.textTracks[0].mode = "showing";
      })
      .catch(() => setNotice("Subtitles could not be loaded for this copy."));
    return () => {
      if (trackEl) trackEl.remove();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [subsOn, detail.subtitles]);

  const handleError = useCallback(() => {
    triedRef.current.add(sourceIdx);
    const next = detail.sources.findIndex((_, i) => !triedRef.current.has(i));
    if (next >= 0) {
      setNotice(`Server unavailable — switching to ${detail.sources[next]?.label ?? "next server"}…`);
      setSourceIdx(next);
    } else {
      setBuffering(false);
      setError("All lawful sources for this title are unavailable right now. Try again later, or pick another title.");
    }
  }, [detail, sourceIdx]);

  const poke = () => {
    setShowControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setShowControls(false), 3200);
  };

  useEffect(() => {
    poke();
    const onKey = (e: KeyboardEvent) => {
      const v = videoRef.current;
      if (!v) return;
      if (e.key === " " || e.key.toLowerCase() === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowRight") v.currentTime += 10;
      else if (e.key === "ArrowLeft") v.currentTime -= 10;
      else if (e.key === "ArrowUp") { v.volume = Math.min(1, v.volume + 0.1); setVolume(v.volume); }
      else if (e.key === "ArrowDown") { v.volume = Math.max(0, v.volume - 0.1); setVolume(v.volume); }
      else if (e.key.toLowerCase() === "f") void toggleFullscreen();
      else if (e.key.toLowerCase() === "m") { v.muted = !v.muted; setMuted(v.muted); }
      else if (e.key === "Escape") props.onClose();
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => saveProgress(false), [saveProgress]);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  };
  const toggleFullscreen = async () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    else await el.requestFullscreen().catch(() => undefined);
  };
  const pip = async () => {
    const v = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<void> }) | null;
    await v?.requestPictureInPicture?.().catch(() => setNotice("Picture-in-Picture is not supported here."));
  };

  let lastTap = 0;
  const onTapZone = (side: "left" | "right") => {
    const now = Date.now();
    const v = videoRef.current;
    if (now - lastTap < 300 && v) {
      v.currentTime += side === "right" ? 10 : -10;
      setNotice(side === "right" ? "+10s" : "−10s");
    }
    lastTap = now;
    poke();
  };

  if (!source) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-black p-6 text-center text-white">
        <div>
          <p className="font-display text-xl font-bold">No lawful source available</p>
          <p className="mt-2 text-sm text-white/70">This title has no rights-cleared stream in MOVIE PLANE yet.</p>
          <button type="button" onClick={props.onClose} className="mt-5 rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-black">Back</button>
        </div>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="fixed inset-0 z-50 bg-black text-white" onMouseMove={poke}>
      <video
        ref={videoRef}
        className="h-full w-full"
        playsInline
        poster={detail.title.backdrop ?? undefined}
        onPlay={() => { setPlaying(true); setBuffering(false); }}
        onPause={() => { setPlaying(false); saveProgress(false); }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onError={handleError}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => {
          setTime(e.currentTarget.currentTime);
          if (Date.now() - lastSave.current > 15000) { lastSave.current = Date.now(); saveProgress(false); }
        }}
        onEnded={() => { saveProgress(true); if (props.hasNext) props.onNext(); }}
        onClick={toggle}
      />
      <button type="button" aria-label="Seek back 10 seconds" className="absolute inset-y-0 left-0 w-1/4" onClick={() => onTapZone("left")} />
      <button type="button" aria-label="Seek forward 10 seconds" className="absolute inset-y-0 right-0 w-1/4" onClick={() => onTapZone("right")} />

      {buffering && !error && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <Loader2 className="h-12 w-12 animate-spin text-[var(--accent)]" aria-label="Buffering" />
        </div>
      )}
      {notice && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 rounded-full bg-black/75 px-4 py-2 text-sm" role="status">{notice}</div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center">
          <div className="max-w-md">
            <p className="font-display text-lg font-bold">Playback unavailable</p>
            <p className="mt-2 text-sm text-white/75">{error}</p>
            <div className="mt-5 flex justify-center gap-3">
              <button type="button" className="rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-black"
                onClick={() => { triedRef.current.clear(); setError(null); setSourceIdx(0); }}>
                Retry sources
              </button>
              <button type="button" className="rounded-full bg-white/15 px-5 py-2 font-semibold" onClick={props.onClose}>Back</button>
            </div>
          </div>
        </div>
      )}
      {detail.introEnd !== null && time > 2 && time < detail.introEnd && (
        <button type="button" className="absolute bottom-28 right-4 rounded-full bg-white px-4 py-2 font-semibold text-black"
          onClick={() => { if (videoRef.current) videoRef.current.currentTime = detail.introEnd ?? 0; }}>
          Skip intro
        </button>
      )}

      <div className={`absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 to-transparent p-4 pt-safe transition-opacity ${showControls ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Close player" onClick={() => { saveProgress(false); props.onClose(); }} className="rounded-full bg-white/10 p-2">
            <ChevronLeft className="h-6 w-6" />
          </button>
          <div className="min-w-0">
            <p className="font-display truncate font-bold">{detail.title.title}</p>
            <p className="text-xs text-white/70">{source.label} · {source.quality}{detail.title.licence ? ` · ${detail.title.licence}` : ""}</p>
          </div>
          <button type="button" aria-label="Close player" onClick={props.onClose} className="ml-auto rounded-full bg-white/10 p-2"><X className="h-5 w-5" /></button>
        </div>
      </div>

      <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4 pb-safe transition-opacity ${showControls ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span>{fmt(time)}</span>
          <input
            aria-label="Seek"
            type="range" min={0} max={duration || 0} step={1} value={Math.min(time, duration || 0)}
            className="h-2 flex-1 accent-[var(--accent)]"
            onChange={(e) => { const v = videoRef.current; if (v) v.currentTime = Number(e.target.value); }}
          />
          <span>{fmt(duration)}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1 sm:gap-2">
          <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="rounded-full bg-[var(--accent)] p-3 text-black">
            {playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
          </button>
          <button type="button" aria-label="Back 10 seconds" className="rounded-full bg-white/10 p-2.5" onClick={() => { if (videoRef.current) videoRef.current.currentTime -= 10; }}><RotateCcw className="h-5 w-5" /></button>
          <button type="button" aria-label="Forward 10 seconds" className="rounded-full bg-white/10 p-2.5" onClick={() => { if (videoRef.current) videoRef.current.currentTime += 10; }}><RotateCw className="h-5 w-5" /></button>
          {props.hasNext && (
            <button type="button" aria-label="Next title" className="rounded-full bg-white/10 p-2.5" onClick={props.onNext}><SkipForward className="h-5 w-5" /></button>
          )}
          <button type="button" aria-label={muted ? "Unmute" : "Mute"} className="rounded-full bg-white/10 p-2.5"
            onClick={() => { const v = videoRef.current; if (v) { v.muted = !v.muted; setMuted(v.muted); } }}>
            {muted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <input aria-label="Volume" type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
            className="hidden w-20 accent-[var(--accent)] sm:block"
            onChange={(e) => { const v = videoRef.current; const val = Number(e.target.value); setVolume(val); if (v) { v.volume = val; v.muted = val === 0; setMuted(val === 0); } }} />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button type="button" aria-label="Server and quality" className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold"
              onClick={() => setMenu(menu === "server" ? "none" : "server")}><Server className="h-4 w-4" />{source.quality}</button>
            <button type="button" aria-label="Playback speed" className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold"
              onClick={() => setMenu(menu === "speed" ? "none" : "speed")}><Gauge className="h-4 w-4" />{speed}×</button>
            {detail.subtitles.length > 0 && (
              <button type="button" aria-label="Subtitles" aria-pressed={subsOn}
                className={`rounded-full px-3 py-2 ${subsOn ? "bg-[var(--accent)] text-black" : "bg-white/10"}`}
                onClick={() => { setSubsOn(!subsOn); setNotice(!subsOn ? "Subtitles on" : "Subtitles off"); }}>
                <Captions className="h-5 w-5" />
              </button>
            )}
            {audioTracks.length > 1 && (
              <button type="button" aria-label="Audio track" className="rounded-full bg-white/10 px-3 py-2 text-xs font-semibold"
                onClick={() => setMenu(menu === "audio" ? "none" : "audio")}>Audio</button>
            )}
            <button type="button" aria-label="Picture in picture" className="rounded-full bg-white/10 p-2.5" onClick={() => void pip()}><PictureInPicture2 className="h-5 w-5" /></button>
            <button type="button" aria-label="Fullscreen" className="rounded-full bg-white/10 p-2.5" onClick={() => void toggleFullscreen()}><Maximize className="h-5 w-5" /></button>
          </div>
        </div>
        {menu === "server" && (
          <div className="glass mt-3 rounded-2xl p-2" role="menu" aria-label="Choose server">
            {detail.sources.map((s, i) => (
              <button key={s.url} type="button" role="menuitem"
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${i === sourceIdx ? "bg-[var(--accent)] font-bold text-black" : "hover:bg-white/10"}`}
                onClick={() => { triedRef.current.delete(i); setSourceIdx(i); setMenu("none"); }}>
                <span>{s.label}{s.lowData ? " · saves data" : ""}</span>
                <span>{s.quality}{s.size ? ` · ${(s.size / 1048576).toFixed(0)} MB` : ""}</span>
              </button>
            ))}
          </div>
        )}
        {menu === "speed" && (
          <div className="glass mt-3 flex flex-wrap gap-2 rounded-2xl p-3" role="menu" aria-label="Choose speed">
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
              <button key={s} type="button" className={`rounded-full px-4 py-2 text-sm font-semibold ${speed === s ? "bg-[var(--accent)] text-black" : "bg-white/10"}`}
                onClick={() => { setSpeed(s); if (videoRef.current) videoRef.current.playbackRate = s; setMenu("none"); }}>
                {s}×
              </button>
            ))}
          </div>
        )}
        {menu === "audio" && (
          <div className="glass mt-3 rounded-2xl p-2" role="menu" aria-label="Choose audio track">
            {audioTracks.map((label, i) => (
              <button key={label} type="button" className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-white/10"
                onClick={() => {
                  const v = videoRef.current as unknown as { audioTracks?: ArrayLike<{ enabled: boolean }> } | null;
                  const tracks = v?.audioTracks;
                  if (tracks) for (let j = 0; j < tracks.length; j++) { const t = tracks[j]; if (t) t.enabled = j === i; }
                  setMenu("none");
                }}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

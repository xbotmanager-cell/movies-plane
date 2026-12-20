import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshStatusLine, SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
Bookmark, Check, ChevronRight, Clapperboard, Download, Film, Heart, Home,
Library, Moon, Pause, Play, Plus, RefreshCw, Search, ShieldCheck, Star,
Sun, Trash2, Tv, User, Wifi, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { Player } from "./player";

const FIELDS = actionFields<typeof Actions>();

type HomeData = ApiResponse<typeof api, "getHome">;
type Title = HomeData["titles"][number];
type Detail = ApiResponse<typeof api, "getTitle">;
type View = "home" | "movies" | "tv" | "downloads" | "library" | "profile" | "search";

const GENRE_ROWS: Array<[string, string]> = [
  ["genre:action", "Action Movies"],
  ["genre:adventure", "Adventure Movies"],
  ["genre:comedy", "Comedy Movies"],
  ["genre:horror", "Horror Movies"],
  ["genre:science fiction", "Science Fiction"],
  ["genre:romance", "Romance"],
  ["genre:animation", "Animation"],
  ["genre:documentary", "Documentary"],
];

function ratingLabel(t: Title): string | null {
  if (t.rating === null) return null;
  return `${t.rating.toFixed(1)}/${t.ratingScale}`;
}

export function App() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("home");
  const [selected, setSelected] = useState<Title | null>(null);
  const [playing, setPlaying] = useState<{ detail: Detail; queue: Title[] } | null>(null);
  const [lowData, setLowData] = useState(() => localStorage.getItem("mp-lowdata") === "1");
  const [theme, setTheme] = useState(() => localStorage.getItem("mp-theme") ?? "dark");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("mp-theme", theme);
  }, [theme]);
  useEffect(() => localStorage.setItem("mp-lowdata", lowData ? "1" : "0"), [lowData]);

  const home = useQuery({ queryKey: ["home"], queryFn: () => api.getHome({}) });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["home"] });
    void queryClient.invalidateQueries({ queryKey: ["library"] });
  };
  const refresh = useMutation({
    mutationFn: () => api.refreshCatalogue({}),
    onError: () => {},
    onSettled: invalidate,
  });

  const titles = useMemo(() => home.data?.titles ?? [], [home.data]);
  const byCategory = (cat: string) =>
    titles.filter((t) => t.categories.includes(cat)).sort((a, b) => b.popularity - a.popularity);
  const libraryKeys = home.data?.libraryKeys ?? [];
  const inLibrary = (key: string, kind: string) => libraryKeys.some((l) => l.key === key && l.kind === kind);

  const toggleLibrary = useMutation({
    mutationFn: (args: { kind: "watchlist" | "favorite"; title: Title }) => api.toggleLibrary(args),
    onSuccess: (_d, args) => setNotice(args.kind === "watchlist" ? "Watchlist updated" : "Favorites updated"),
    onError: () => setNotice("Could not update your library."),
    onSettled: invalidate,
  });

  const openPlayer = async (title: Title, queue: Title[] = []) => {
    try {
      const detail = await api.getTitle({ source: title.source, externalId: title.externalId });
      if (detail.sources.length === 0) {
        setSelected(title);
        setNotice("No lawful stream for this title yet — see where to watch.");
        return;
      }
      setPlaying({ detail, queue });
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not load this title.");
    }
  };

  const nav: Array<{ id: View; label: string; icon: typeof Home }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "movies", label: "Movies", icon: Film },
    { id: "tv", label: "TV Shows", icon: Tv },
    { id: "downloads", label: "Downloads", icon: Download },
    { id: "library", label: "Library", icon: Library },
    { id: "profile", label: "Profile", icon: User },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--border)] bg-[var(--surface)] p-5 lg:flex">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[var(--accent)] text-[var(--on-accent)]">
            <Clapperboard className="h-6 w-6" />
          </span>
          <div>
            <p className="font-display text-lg font-black leading-none">MOVIE PLANE</p>
            <p className="text-xs text-[var(--dim)]">Classics that actually play</p>
          </div>
        </div>
        <nav className="mt-8 space-y-1" aria-label="Main">
          {nav.map((n) => (
            <button key={n.id} type="button" onClick={() => setView(n.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 font-semibold ${view === n.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "hover:bg-[var(--surface2)]"}`}>
              <n.icon className="h-5 w-5" />{n.label}
            </button>
          ))}
          <button type="button" onClick={() => setView("search")}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 font-semibold ${view === "search" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "hover:bg-[var(--surface2)]"}`}>
            <Search className="h-5 w-5" />Search
          </button>
        </nav>
        <div className="mt-auto space-y-3 text-sm">
          <label className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface2)] px-3 py-2.5">
            <span className="flex items-center gap-2 font-semibold"><Wifi className="h-4 w-4" />Low-data</span>
            <input type="checkbox" aria-label="Low-data mode" checked={lowData} onChange={(e) => setLowData(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
          </label>
          <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="flex w-full items-center gap-2 rounded-xl bg-[var(--surface2)] px-3 py-2.5 font-semibold">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === "dark" ? "Light theme" : "Dark theme"}
          </button>
          <p className="px-1 text-xs leading-relaxed text-[var(--dim)]">
            Playable films are public-domain/CC copies from the Internet Archive. TV discovery via TVmaze (CC BY-SA).
          </p>
        </div>
      </aside>

      <main className="pb-24 lg:pb-10 lg:pl-60">
        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex items-center gap-2 bg-[var(--bg)]/90 px-4 pb-2 pt-safe backdrop-blur lg:hidden">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--accent)] text-[var(--on-accent)]">
            <Clapperboard className="h-5 w-5" />
          </span>
          <p className="font-display text-base font-black">MOVIE PLANE</p>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" aria-label="Search" onClick={() => setView("search")} className="rounded-full bg-[var(--surface)] p-2.5"><Search className="h-5 w-5" /></button>
            <button type="button" aria-label={lowData ? "Low-data on" : "Low-data off"} aria-pressed={lowData}
              onClick={() => setLowData(!lowData)}
              className={`rounded-full p-2.5 ${lowData ? "bg-[var(--teal)] text-black" : "bg-[var(--surface)]"}`}><Wifi className="h-5 w-5" /></button>
            <button type="button" aria-label="Profile" onClick={() => setView("profile")} className="rounded-full bg-[var(--surface)] p-2.5"><User className="h-5 w-5" /></button>
          </div>
        </header>

        {notice && (
          <div role="status" className="mx-4 mt-2 flex items-center justify-between rounded-xl bg-[var(--surface2)] px-4 py-2.5 text-sm font-medium lg:mx-8">
            {notice}
            <button type="button" aria-label="Dismiss" onClick={() => setNotice("")}><X className="h-4 w-4" /></button>
          </div>
        )}

        {home.isPending && <HomeSkeleton />}
        {home.error && (
          <div className="mx-4 mt-10 rounded-2xl bg-[var(--surface)] p-6 text-center lg:mx-8">
            <p className="font-display text-lg font-bold">Catalogue could not load</p>
            <p className="mt-1 text-sm text-[var(--dim)]">Check your connection and try again.</p>
            <button type="button" onClick={() => void home.refetch()} className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 font-bold text-[var(--on-accent)]">Retry</button>
          </div>
        )}

        {home.data && view === "home" && (
          <HomeView
            titles={titles}
            byCategory={byCategory}
            continueWatching={home.data.continueWatching}
            onSelect={setSelected}
            onPlay={(t, q) => void openPlayer(t, q)}
            status={home.data.status}
            refresh={refresh}
          />
        )}
        {home.data && view === "movies" && (
          <BrowseView kind="movie" titles={titles.filter((t) => t.kind === "movie")} onSelect={setSelected} onPlay={(t) => void openPlayer(t)} />
        )}
        {home.data && view === "tv" && (
          <TvView titles={titles} byCategory={byCategory} onSelect={setSelected} onPlay={(t, q) => void openPlayer(t, q)} />
        )}
        {view === "search" && <SearchView onSelect={setSelected} onPlay={(t) => void openPlayer(t)} />}
        {view === "downloads" && <DownloadsView setNotice={setNotice} />}
        {view === "library" && (
          <LibraryView onSelect={setSelected} onPlay={(t) => void openPlayer(t)} goHome={() => setView("home")} />
        )}
        {view === "profile" && (
          <ProfileView
            lowData={lowData} setLowData={setLowData}
            theme={theme} setTheme={setTheme}
            status={home.data?.status}
            refresh={refresh}
          />
        )}
      </main>

      {/* Mobile bottom nav */}
      <nav aria-label="Main" className="glass fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] pb-safe lg:hidden">
        <div className="grid grid-cols-5">
          {nav.filter((n) => n.id !== "profile").map((n) => (
            <button key={n.id} type="button" onClick={() => setView(n.id)}
              className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${view === n.id ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
              <n.icon className="h-6 w-6" />{n.label}
            </button>
          ))}
        </div>
      </nav>

      {selected && (
        <DetailView
          title={selected}
          inWatchlist={inLibrary(selected.key, "watchlist")}
          inFavorites={inLibrary(selected.key, "favorite")}
          onToggle={(kind) => toggleLibrary.mutate({ kind, title: selected })}
          onClose={() => setSelected(null)}
          onPlay={(detail, queue) => { setSelected(null); setPlaying({ detail, queue }); }}
          onSelect={setSelected}
          setNotice={setNotice}
          lowData={lowData}
        />
      )}
      {playing && (
        <Player
          detail={playing.detail}
          startPosition={playing.detail.progress?.position ?? 0}
          lowData={lowData}
          hasNext={playing.queue.length > 0}
          onNext={() => {
            const [next, ...rest] = playing.queue;
            if (next) void openPlayer(next, rest);
          }}
          onClose={() => { setPlaying(null); invalidate(); }}
        />
      )}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="px-4 pt-4 lg:px-8" aria-label="Loading catalogue">
      <div className="skeleton h-72 rounded-3xl lg:h-96" />
      <div className="mt-8 flex gap-3 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-44 w-28 shrink-0 rounded-2xl" />)}
      </div>
      <p className="mt-6 text-sm text-[var(--dim)]">Loading the catalogue from the Internet Archive…</p>
    </div>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone?: "play" | "licence" | "dim" }) {
  const cls = tone === "play" ? "bg-[var(--danger)] text-white" : tone === "licence" ? "bg-[var(--teal)] text-black" : "bg-black/65 text-white";
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>{children}</span>;
}

function PosterCard({ t, onSelect, progressPct }: { t: Title; onSelect: (t: Title) => void; progressPct?: number }) {
  return (
    <button type="button" onClick={() => onSelect(t)} className="group w-32 shrink-0 text-left sm:w-40" aria-label={`${t.title}${t.year ? ` (${t.year})` : ""}`}>
      <span className="relative block aspect-[2/3] overflow-hidden rounded-2xl bg-[var(--surface2)]">
        {t.poster ? (
          <img src={t.poster} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <span className="grid h-full place-items-center p-3 text-center font-display font-bold text-[var(--dim)]">{t.title}</span>
        )}
        <span className="absolute left-2 top-2 flex gap-1">
          {t.playable ? <Badge tone="play">Play</Badge> : <Badge>Discover</Badge>}
        </span>
        {ratingLabel(t) && (
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white">
            <Star className="h-3 w-3 fill-[var(--accent)] text-[var(--accent)]" />{ratingLabel(t)}
          </span>
        )}
        {progressPct !== undefined && (
          <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60">
            <span className="block h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, progressPct)}%` }} />
          </span>
        )}
      </span>
      <span className="mt-2 line-clamp-2 block text-sm font-semibold leading-snug">{t.title}</span>
      <span className="block text-xs text-[var(--dim)]">
        {[t.year, t.genres[0], t.licence].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

function Row({ heading, sub, children }: { heading: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="flex items-baseline gap-3 px-4 lg:px-8">
        <h2 className="font-display text-lg font-extrabold sm:text-xl">{heading}</h2>
        {sub && <p className="text-xs text-[var(--dim)]">{sub}</p>}
      </div>
      <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 lg:px-8">{children}</div>
    </section>
  );
}

function HomeView(props: {
  titles: Title[];
  byCategory: (c: string) => Title[];
  continueWatching: HomeData["continueWatching"];
  onSelect: (t: Title) => void;
  onPlay: (t: Title, q: Title[]) => void;
  status: HomeData["status"];
  refresh: ReturnType<typeof useMutation<{ status: HomeData["status"]; count: number }, Error, void>>;
}) {
  const featured = useMemo(() => {
    const slate = props.byCategory("slate");
    const feat = props.titles.filter((t) => t.featured && t.playable);
    const merged = [...feat, ...slate, ...props.byCategory("trending")];
    const seen = new Set<string>();
    return merged.filter((t) => (seen.has(t.key) ? false : (seen.add(t.key), true))).slice(0, 6);
  }, [props]);
  const [heroIdx, setHeroIdx] = useState(0);
  useEffect(() => {
    if (featured.length < 2) return;
    const id = window.setInterval(() => setHeroIdx((i) => (i + 1) % featured.length), 7000);
    return () => window.clearInterval(id);
  }, [featured.length]);
  const hero = featured[heroIdx % Math.max(1, featured.length)];

  const recommended = useMemo(() => {
    const top = props.byCategory("topRated");
    return top.length ? top : props.byCategory("popular");
  }, [props]);

  if (props.titles.length === 0) {
    return (
      <div className="mx-4 mt-10 rounded-3xl bg-[var(--surface)] p-8 text-center lg:mx-8">
        <Clapperboard className="mx-auto h-10 w-10 text-[var(--accent)]" />
        <p className="font-display mt-3 text-xl font-bold">Catalogue is empty right now</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--dim)]">
          The lawful sources could not be reached. No fake titles here — try refreshing.
        </p>
        <button type="button" onClick={() => props.refresh.mutate()} disabled={props.refresh.isPending}
          className="mt-5 rounded-full bg-[var(--accent)] px-6 py-2.5 font-bold text-[var(--on-accent)]">
          {props.refresh.isPending ? "Refreshing…" : "Refresh catalogue"}
        </button>
        <RefreshStatusLine status={props.status} mutation={props.refresh} className="mt-3 text-sm text-[var(--dim)]" />
      </div>
    );
  }

  return (
    <div className="rise">
      {hero && (
        <section className="relative mx-0 overflow-hidden lg:mx-8 lg:mt-6 lg:rounded-[2rem]" aria-label="Featured">
          <img src={hero.backdrop ?? hero.poster ?? ""} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-[2px]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-black/45 to-black/20" />
          <div className="relative flex min-h-[26rem] flex-col justify-end p-5 pb-8 text-white sm:min-h-[30rem] lg:p-10">
            <div className="flex flex-wrap gap-2">
              <Badge tone="play">Now playing free</Badge>
              {hero.licence && <Badge tone="licence">{hero.licence}</Badge>}
              {hero.year && <Badge>{hero.year}</Badge>}
              {ratingLabel(hero) && <Badge>★ {ratingLabel(hero)}</Badge>}
            </div>
            <h1 className="font-display mt-3 max-w-3xl text-4xl font-black leading-[1.02] sm:text-6xl">{hero.title}</h1>
            {hero.overview && <p className="mt-3 line-clamp-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">{hero.overview}</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={() => props.onPlay(hero, featured.filter((t) => t.key !== hero.key))}
                className="flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-display font-extrabold text-black">
                <Play className="h-5 w-5 fill-black" />Watch Now
              </button>
              <button type="button" onClick={() => props.onSelect(hero)}
                className="glass rounded-full px-6 py-3 font-display font-bold text-white">Details</button>
            </div>
            <div className="mt-6 flex gap-2" aria-label="Featured titles">
              {featured.map((t, i) => (
                <button key={t.key} type="button" aria-label={`Featured: ${t.title}`} onClick={() => setHeroIdx(i)}
                  className={`h-1.5 min-h-0 rounded-full transition-all ${i === heroIdx ? "w-10 bg-[var(--accent)]" : "w-4 bg-white/40"}`} />
              ))}
            </div>
          </div>
        </section>
      )}

      {props.continueWatching.length > 0 && (
        <Row heading="Continue Watching">
          {props.continueWatching.map((c) => (
            <PosterCard key={c.title.key} t={c.title} onSelect={props.onSelect}
              progressPct={c.duration ? (c.position / c.duration) * 100 : 0} />
          ))}
        </Row>
      )}
      <Row heading="Play Now — Launch Classics" sub="verified public-domain copies">
        {props.byCategory("slate").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Trending Movies" sub="most watched on the Archive">
        {props.byCategory("trending").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Watch on Mobile Data" sub="player picks the 512Kb low-data server where available">
        {props.byCategory("trending").slice(0, 14).map((t) => <PosterCard key={`ld-${t.key}`} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Latest Classics">
        {props.byCategory("latest").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Popular Movies">
        {props.byCategory("popular").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Recently Added">
        {props.byCategory("recentlyAdded").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Top Rated">
        {props.byCategory("topRated").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Recommended For You">
        {recommended.map((t) => <PosterCard key={`rec-${t.key}`} t={t} onSelect={props.onSelect} />)}
      </Row>
      {GENRE_ROWS.map(([cat, label]) => {
        const items = props.byCategory(cat);
        if (!items.length) return null;
        return (
          <Row key={cat} heading={label}>
            {items.map((t) => <PosterCard key={`${cat}-${t.key}`} t={t} onSelect={props.onSelect} />)}
          </Row>
        );
      })}
      <Row heading="Popular TV Shows" sub="discovery via TVmaze">
        {props.byCategory("popularTv").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <Row heading="Classic TV — Playable Episodes">
        {props.byCategory("classicTv").map((t) => <PosterCard key={t.key} t={t} onSelect={props.onSelect} />)}
      </Row>
      <div className="px-4 pt-8 lg:px-8">
        <RefreshStatusLine status={props.status} mutation={props.refresh} className="text-xs text-[var(--dim)]" />
      </div>
    </div>
  );
}

// ---------- Download manager (progress / pause / resume / cancel) ----------
interface ActiveDownload {
  id: number; titleKey: string; title: string; poster: string | null;
  url: string; fileName: string; chunks: Uint8Array[]; received: number; total: number;
  status: "downloading" | "paused" | "complete" | "failed" | "cancelled";
  controller: AbortController | null;
}
const activeDownloads = new Map<number, ActiveDownload>();
const downloadListeners = new Set<() => void>();
function notifyDownloads() { downloadListeners.forEach((fn) => fn()); }
function useDownloadTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    downloadListeners.add(fn);
    return () => { downloadListeners.delete(fn); };
  }, []);
}

async function runDownload(d: ActiveDownload) {
  d.status = "downloading";
  d.controller = new AbortController();
  notifyDownloads();
  try {
    const headers: Record<string, string> = d.received > 0 ? { Range: `bytes=${d.received}-` } : {};
    const res = await fetch(d.url, { headers, signal: d.controller.signal });
    if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
    if (d.received > 0 && res.status === 200) { d.chunks = []; d.received = 0; }
    const length = Number(res.headers.get("content-length") ?? 0);
    d.total = d.received + (Number.isFinite(length) ? length : 0);
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Streaming not supported");
    let lastReport = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) { d.chunks.push(value); d.received += value.byteLength; }
      if (Date.now() - lastReport > 600) {
        lastReport = Date.now();
        notifyDownloads();
        void api.recordDownload({
          id: d.id, titleKey: d.titleKey, title: d.title, poster: d.poster, url: d.url,
          fileName: d.fileName, size: d.total, status: "downloading",
          progressPct: d.total ? (d.received / d.total) * 100 : 0,
        }).catch(() => undefined);
      }
    }
    d.status = "complete";
    const blob = new Blob(d.chunks as BlobPart[], { type: "video/mp4" });
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = d.fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    d.chunks = [];
    await api.recordDownload({
      id: d.id, titleKey: d.titleKey, title: d.title, poster: d.poster, url: d.url,
      fileName: d.fileName, size: d.total || d.received, status: "complete", progressPct: 100,
    }).catch(() => undefined);
  } catch (e) {
    if ((e as Error).name === "AbortError") {
      if (d.status === "downloading") d.status = "paused";
    } else {
      d.status = "failed";
    }
    await api.recordDownload({
      id: d.id, titleKey: d.titleKey, title: d.title, poster: d.poster, url: d.url,
      fileName: d.fileName, size: d.total, status: d.status,
      progressPct: d.total ? (d.received / d.total) * 100 : 0,
    }).catch(() => undefined);
  }
  notifyDownloads();
}

async function startDownload(title: Title, source: Detail["sources"][number]): Promise<void> {
  const fileName = `${title.title.replace(/[^\w\- ]+/g, "").trim() || "movie-plane"}.mp4`;
  const { id } = await api.recordDownload({
    id: null, titleKey: title.key, title: title.title, poster: title.poster,
    url: source.url, fileName, size: source.size, status: "downloading", progressPct: 0,
  });
  const d: ActiveDownload = {
    id, titleKey: title.key, title: title.title, poster: title.poster, url: source.url,
    fileName, chunks: [], received: 0, total: source.size, status: "downloading", controller: null,
  };
  activeDownloads.set(id, d);
  void runDownload(d);
}

function BrowseView({ kind, titles, onSelect, onPlay }: {
  kind: "movie"; titles: Title[]; onSelect: (t: Title) => void; onPlay: (t: Title) => void;
}) {
  void kind; void onPlay;
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState<"popularity" | "newest" | "rating">("popularity");
  const genres = ["", ...GENRE_ROWS.map(([c]) => c.replace("genre:", ""))];
  const items = useMemo(() => {
    const seen = new Set<string>();
    let list = titles.filter((t) => (seen.has(t.key) ? false : (seen.add(t.key), true)));
    if (genre) list = list.filter((t) => t.categories.includes(`genre:${genre}`) || t.genres.some((g) => g.toLowerCase() === genre));
    list = [...list].sort((a, b) =>
      sort === "newest" ? (b.year ?? 0) - (a.year ?? 0)
      : sort === "rating" ? (b.rating ?? 0) / b.ratingScale - (a.rating ?? 0) / a.ratingScale
      : b.popularity - a.popularity);
    return list;
  }, [titles, genre, sort]);
  return (
    <div className="px-4 pt-4 lg:px-8">
      <h1 className="font-display text-3xl font-black">Movies</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">Every film here is a rights-cleared copy you can press play on.</p>
      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by genre">
        {genres.map((g) => (
          <button key={g || "all"} type="button" onClick={() => setGenre(g)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold capitalize ${genre === g ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"}`}>
            {g || "All genres"}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm font-semibold">
        Sort
        <select aria-label="Sort movies" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
          className="rounded-xl bg-[var(--surface)] px-3 py-2">
          <option value="popularity">Most watched</option>
          <option value="newest">Newest</option>
          <option value="rating">Highest rated</option>
        </select>
      </label>
      <div className="mt-5 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7">
        {items.map((t) => (
          <div key={t.key} className="[&>button]:w-full"><PosterCard t={t} onSelect={onSelect} /></div>
        ))}
      </div>
      {items.length === 0 && <p className="mt-10 text-center text-[var(--dim)]">No films in this genre yet — try Search for the full Archive catalogue.</p>}
    </div>
  );
}

function TvView({ titles, byCategory, onSelect, onPlay }: {
  titles: Title[]; byCategory: (c: string) => Title[];
  onSelect: (t: Title) => void; onPlay: (t: Title, q: Title[]) => void;
}) {
  void titles;
  const popular = byCategory("popularTv");
  const classic = byCategory("classicTv");
  const genres = [...new Set(popular.flatMap((t) => t.genres))].slice(0, 8);
  return (
    <div className="rise pt-4">
      <div className="px-4 lg:px-8">
        <h1 className="font-display text-3xl font-black">TV Shows</h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--dim)]">
          Modern shows are discovery with seasons, episodes and cast (TVmaze). Classic TV below is public-domain and plays right here.
        </p>
      </div>
      <Row heading="Popular TV Shows">
        {popular.map((t) => <PosterCard key={t.key} t={t} onSelect={onSelect} />)}
      </Row>
      <Row heading="Classic TV — Play Now" sub="public-domain episodes">
        {classic.map((t) => <PosterCard key={t.key} t={t} onSelect={onSelect} />)}
      </Row>
      {genres.map((g) => {
        const items = popular.filter((t) => t.genres.includes(g));
        if (items.length < 3) return null;
        return (
          <Row key={g} heading={`${g} Shows`}>
            {items.map((t) => <PosterCard key={`${g}-${t.key}`} t={t} onSelect={onSelect} />)}
          </Row>
        );
      })}
      {classic[0] && (
        <div className="px-4 pt-8 lg:px-8">
          <button type="button" onClick={() => onPlay(classic[0] as Title, classic.slice(1))}
            className="flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-display font-extrabold text-[var(--on-accent)]">
            <Play className="h-5 w-5 fill-current" />Binge classic TV
          </button>
        </div>
      )}
    </div>
  );
}

function SearchView({ onSelect, onPlay }: { onSelect: (t: Title) => void; onPlay: (t: Title) => void }) {
  void onPlay;
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [kind, setKind] = useState<"all" | "movie" | "tv">("all");
  const [genre, setGenre] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [minRating, setMinRating] = useState(0);
  const [sort, setSort] = useState<"popularity" | "newest" | "rating">("popularity");
  const [page, setPage] = useState(0);
  const [extra, setExtra] = useState<Title[]>([]);

  const args = {
    query: submitted, kind, genre,
    yearFrom: yearFrom ? Number(yearFrom) : null,
    yearTo: yearTo ? Number(yearTo) : null,
    minRating, sort, page: 0,
  };
  const search = useQuery({
    queryKey: ["search", args],
    queryFn: () => api.searchCatalogue(args),
    enabled: submitted.length > 0 || genre.length > 0,
  });
  const loadMore = useMutation({
    mutationFn: () => api.searchCatalogue({ ...args, page: page + 1 }),
    onSuccess: (data) => { setPage(page + 1); setExtra((prev) => [...prev, ...data.results]); },
  });
  const results = [...(search.data?.results ?? []), ...extra];
  const submit = () => { setPage(0); setExtra([]); setSubmitted(query.trim()); };

  return (
    <div className="px-4 pt-4 lg:px-8">
      <h1 className="font-display text-3xl font-black">Search & Discover</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">Search playable classics by title, actor/director or genre — plus TV shows and people.</p>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="sr-only" htmlFor="mp-search">Search titles, actors, directors</label>
        <input {...FIELDS.searchCatalogue.query} id="mp-search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Try “Chaplin”, “horror”, “Breaking Bad”…"
          className="min-w-0 flex-1 rounded-2xl bg-[var(--surface)] px-4 py-3 outline-none ring-[var(--accent)] focus:ring-2" />
        <button type="submit" className="flex items-center gap-2 rounded-2xl bg-[var(--accent)] px-5 font-display font-extrabold text-[var(--on-accent)]">
          <Search className="h-5 w-5" />Search
        </button>
      </form>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <label className="text-xs font-semibold text-[var(--dim)]">Type
          <select aria-label="Content type" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="mt-1 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]">
            <option value="all">Movies + TV</option><option value="movie">Movies</option><option value="tv">TV shows</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-[var(--dim)]">Genre
          <select aria-label="Genre" value={genre} onChange={(e) => { setGenre(e.target.value); setPage(0); setExtra([]); }} className="mt-1 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-sm capitalize text-[var(--text)]">
            <option value="">Any genre</option>
            {GENRE_ROWS.map(([c]) => { const g = c.replace("genre:", ""); return <option key={g} value={g}>{g}</option>; })}
          </select>
        </label>
        <label className="text-xs font-semibold text-[var(--dim)]">Year from
          <input {...FIELDS.searchCatalogue.yearFrom} aria-label="Year from" inputMode="numeric" value={yearFrom} onChange={(e) => setYearFrom(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="1920" className="mt-1 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]" />
        </label>
        <label className="text-xs font-semibold text-[var(--dim)]">Year to
          <input {...FIELDS.searchCatalogue.yearTo} aria-label="Year to" inputMode="numeric" value={yearTo} onChange={(e) => setYearTo(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="1977" className="mt-1 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]" />
        </label>
        <label className="text-xs font-semibold text-[var(--dim)]">Min rating (of 10)
          <select aria-label="Minimum rating" value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} className="mt-1 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]">
            {[0, 5, 6, 7, 8].map((r) => <option key={r} value={r}>{r === 0 ? "Any" : `${r}+`}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-[var(--dim)]">Sort
          <select aria-label="Sort results" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="mt-1 w-full rounded-xl bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text)]">
            <option value="popularity">Popularity</option><option value="newest">Newest</option><option value="rating">Highest rated</option>
          </select>
        </label>
      </div>
      {(submitted || genre) && (
        <button type="button" onClick={submit} className="mt-3 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-semibold">Apply filters</button>
      )}
      {search.isFetching && <p className="mt-6 text-sm text-[var(--dim)]">Searching the Archive and TVmaze…</p>}
      {search.data?.note && <p role="status" className="mt-4 rounded-xl bg-[var(--surface)] px-4 py-3 text-sm">{search.data.note}</p>}
      {search.data && search.data.people.length > 0 && (
        <div className="mt-6">
          <h2 className="font-display text-lg font-extrabold">People</h2>
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto">
            {search.data.people.map((p) => (
              <button key={p.name} type="button" onClick={() => { setQuery(p.name); setSubmitted(p.name); }}
                className="w-24 shrink-0 text-center">
                {p.image
                  ? <img src={p.image} alt="" loading="lazy" className="mx-auto h-24 w-24 rounded-full object-cover" />
                  : <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[var(--surface2)]"><User className="h-8 w-8" /></span>}
                <span className="mt-2 block text-sm font-semibold">{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {results.length > 0 && (
        <>
          <h2 className="font-display mt-8 text-lg font-extrabold">{results.length} results</h2>
          <div className="mt-4 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-7">
            {results.map((t, i) => (
              <div key={`${t.key}-${i}`} className="[&>button]:w-full"><PosterCard t={t} onSelect={onSelect} /></div>
            ))}
          </div>
          <button type="button" disabled={loadMore.isPending} onClick={() => loadMore.mutate()}
            className="mt-8 rounded-full bg-[var(--surface2)] px-6 py-3 font-display font-bold">
            {loadMore.isPending ? "Loading…" : "Load more films"}
          </button>
        </>
      )}
      {search.data && results.length === 0 && !search.isFetching && (
        <p className="mt-10 text-center text-[var(--dim)]">Nothing rights-cleared matched. Try a classic title, a genre, or widen the years.</p>
      )}
      {!submitted && !genre && (
        <div className="mt-8 flex flex-wrap gap-2">
          {["Chaplin", "Nosferatu", "horror", "Sherlock Holmes", "western", "Tarzan"].map((s) => (
            <button key={s} type="button" onClick={() => { setQuery(s); setSubmitted(s); }}
              className="rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-semibold">{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function DetailView(props: {
  title: Title;
  inWatchlist: boolean;
  inFavorites: boolean;
  onToggle: (kind: "watchlist" | "favorite") => void;
  onClose: () => void;
  onPlay: (detail: Detail, queue: Title[]) => void;
  onSelect: (t: Title) => void;
  setNotice: (s: string) => void;
  lowData: boolean;
}) {
  const detail = useQuery({
    queryKey: ["title", props.title.source, props.title.externalId],
    queryFn: () => api.getTitle({ source: props.title.source, externalId: props.title.externalId }),
  });
  const [season, setSeason] = useState(1);
  const [episodeIdx, setEpisodeIdx] = useState(0);
  const t = detail.data?.title ?? props.title;
  const seasons = [...new Set((detail.data?.episodes ?? []).map((e) => e.season))].sort((a, b) => a - b);
  const seasonEpisodes = (detail.data?.episodes ?? []).filter((e) => e.season === season);
  const downloadable = (detail.data?.sources ?? []).filter((s) => s.downloadable);
  const preferredDownload = props.lowData
    ? downloadable.find((s) => s.lowData) ?? downloadable[0]
    : downloadable[0];

  const download = useMutation({
    mutationFn: async () => {
      if (!preferredDownload) throw new Error("No downloadable lawful source.");
      await startDownload(t, preferredDownload);
    },
    onSuccess: () => props.setNotice("Download started — track it in Downloads."),
    onError: (e) => props.setNotice(e instanceof Error ? e.message : "Download could not start."),
  });

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[var(--bg)]" role="dialog" aria-label={t.title}>
      <div className="relative">
        {(t.backdrop ?? t.poster) && (
          <img src={t.backdrop ?? t.poster ?? ""} alt="" className="h-72 w-full scale-105 object-cover opacity-80 blur-[1px] sm:h-96" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-black/35 to-black/30" />
        <button type="button" aria-label="Back" onClick={props.onClose}
          className="glass absolute left-4 top-4 mt-safe rounded-full p-2.5 text-white">
          <ChevronRight className="h-6 w-6 rotate-180" />
        </button>
        <div className="absolute inset-x-0 bottom-0 p-5 text-white lg:p-10">
          <div className="flex flex-wrap gap-2">
            {t.playable ? <Badge tone="play">Playable here</Badge> : <Badge>Discovery</Badge>}
            {t.licence && <Badge tone="licence">{t.licence}</Badge>}
            {t.year && <Badge>{t.year}</Badge>}
            {ratingLabel(t) && <Badge>★ {ratingLabel(t)}</Badge>}
            {t.runtime && <Badge>{t.runtime}</Badge>}
          </div>
          <h1 className="font-display mt-3 max-w-3xl text-4xl font-black leading-tight sm:text-5xl">{t.title}</h1>
          <p className="mt-2 text-sm text-white/85">{[t.genres.join(" · "), t.creator].filter(Boolean).join("  —  ")}</p>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-5 pb-16 lg:px-10">
        <div className="flex flex-wrap gap-3">
          {detail.data && detail.data.sources.length > 0 ? (
            <button type="button" onClick={() => props.onPlay(detail.data, detail.data.similar)}
              className="flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-display font-extrabold text-[var(--on-accent)]">
              <Play className="h-5 w-5 fill-current" />
              {detail.data.progress && detail.data.progress.position > 30 ? "Resume" : "Watch Now"}
            </button>
          ) : detail.isPending ? (
            <span className="rounded-full bg-[var(--surface2)] px-6 py-3 font-semibold text-[var(--dim)]">Checking lawful sources…</span>
          ) : null}
          {preferredDownload && (
            <button type="button" disabled={download.isPending} onClick={() => download.mutate()}
              className="flex items-center gap-2 rounded-full bg-[var(--surface2)] px-5 py-3 font-display font-bold">
              <Download className="h-5 w-5" />
              Download{preferredDownload.size ? ` · ${(preferredDownload.size / 1048576).toFixed(0)} MB` : ""}
              {preferredDownload.lowData ? " · low-data" : ""}
            </button>
          )}
          <button type="button" aria-pressed={props.inWatchlist} onClick={() => props.onToggle("watchlist")}
            className={`flex items-center gap-2 rounded-full px-5 py-3 font-display font-bold ${props.inWatchlist ? "bg-[var(--teal)] text-black" : "bg-[var(--surface2)]"}`}>
            {props.inWatchlist ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}Watchlist
          </button>
          <button type="button" aria-pressed={props.inFavorites} onClick={() => props.onToggle("favorite")}
            className={`flex items-center gap-2 rounded-full px-5 py-3 font-display font-bold ${props.inFavorites ? "bg-[var(--danger)] text-white" : "bg-[var(--surface2)]"}`}>
            <Heart className={`h-5 w-5 ${props.inFavorites ? "fill-current" : ""}`} />Favorite
          </button>
        </div>

        {detail.error && (
          <p role="status" className="mt-5 rounded-2xl bg-[var(--surface)] p-4 text-sm">
            {detail.error instanceof Error ? detail.error.message : "Details could not load."}
          </p>
        )}
        {t.overview && <p className="mt-6 max-w-3xl leading-relaxed text-[var(--text)]/90">{t.overview}</p>}

        {detail.data && (
          <>
            <section className="mt-8 rounded-3xl bg-[var(--surface)] p-5">
              <h2 className="font-display flex items-center gap-2 text-lg font-extrabold">
                <ShieldCheck className="h-5 w-5 text-[var(--teal)]" />Streaming options
              </h2>
              {detail.data.sources.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {detail.data.sources.map((s) => (
                    <li key={s.url} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface2)] px-4 py-3 text-sm">
                      <span className="font-semibold">{s.label}{s.lowData ? " · saves data" : ""}</span>
                      <span className="text-[var(--dim)]">{s.quality}{s.size ? ` · ${(s.size / 1048576).toFixed(0)} MB` : ""}{s.downloadable ? " · download allowed" : ""}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                  No rights-cleared stream for this title in MOVIE PLANE yet — we never fake playable links.
                  {detail.data.watchUrl ? " Watch it through the official provider below." : ""}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
                {detail.data.watchUrl && (
                  <a href={detail.data.watchUrl} target="_blank" rel="noreferrer"
                    className="rounded-full bg-[var(--accent)] px-4 py-2 font-display font-bold text-[var(--on-accent)]">
                    {t.source === "archive" ? "View on Internet Archive" : "Where to watch"}
                  </a>
                )}
                {t.licenceUrl && (
                  <a href={t.licenceUrl} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--surface2)] px-4 py-2">
                    Licence: {t.licence}
                  </a>
                )}
              </div>
              {t.licence && (
                <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                  Rights note: this copy is marked {t.licence} on the Internet Archive. Public-domain status can differ by country,
                  and restored copies or new scores can carry fresh rights.
                </p>
              )}
            </section>

            {detail.data.cast.length > 0 && (
              <section className="mt-8">
                <h2 className="font-display text-lg font-extrabold">Cast</h2>
                <div className="no-scrollbar mt-3 flex gap-4 overflow-x-auto pb-1">
                  {detail.data.cast.map((c) => (
                    <div key={`${c.name}-${c.character}`} className="w-24 shrink-0 text-center">
                      {c.image
                        ? <img src={c.image} alt="" loading="lazy" className="mx-auto h-24 w-24 rounded-full object-cover" />
                        : <span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[var(--surface2)]"><User className="h-8 w-8" /></span>}
                      <p className="mt-2 text-sm font-semibold leading-tight">{c.name}</p>
                      <p className="text-xs text-[var(--dim)]">{c.character}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {detail.data.episodes.length > 0 && (
              <section className="mt-8">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-lg font-extrabold">Episodes</h2>
                  <label className="text-sm font-semibold">Season
                    <select aria-label="Season" value={season}
                      onChange={(e) => { setSeason(Number(e.target.value)); setEpisodeIdx(0); }}
                      className="ml-2 rounded-xl bg-[var(--surface)] px-3 py-2">
                      {seasons.map((s) => <option key={s} value={s}>Season {s}</option>)}
                    </select>
                  </label>
                  <span className="text-xs text-[var(--dim)]">Episode guide via TVmaze — playback via official provider</span>
                </div>
                <div className="mt-4 space-y-3">
                  {seasonEpisodes.map((e, i) => (
                    <button key={e.id} type="button" onClick={() => setEpisodeIdx(i)}
                      className={`flex w-full gap-4 rounded-3xl p-3 text-left ${i === episodeIdx ? "bg-[var(--surface2)] ring-2 ring-[var(--accent)]" : "bg-[var(--surface)]"}`}>
                      {e.image
                        ? <img src={e.image} alt="" loading="lazy" className="h-20 w-32 shrink-0 rounded-2xl object-cover" />
                        : <span className="grid h-20 w-32 shrink-0 place-items-center rounded-2xl bg-[var(--surface2)]"><Tv className="h-7 w-7 text-[var(--dim)]" /></span>}
                      <span className="min-w-0">
                        <span className="font-display block font-bold">S{e.season} E{e.number ?? "—"} · {e.name}</span>
                        <span className="block text-xs text-[var(--dim)]">
                          {[e.airdate, e.runtime ? `${e.runtime} min` : null, e.rating ? `★ ${e.rating.toFixed(1)}` : null].filter(Boolean).join(" · ")}
                        </span>
                        {e.summary && <span className="mt-1 line-clamp-2 block text-sm text-[var(--text)]/85">{e.summary}</span>}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex gap-3">
                  <button type="button" disabled={episodeIdx === 0} onClick={() => setEpisodeIdx(episodeIdx - 1)}
                    className="rounded-full bg-[var(--surface2)] px-5 py-2.5 font-semibold disabled:opacity-40">Previous episode</button>
                  <button type="button" disabled={episodeIdx >= seasonEpisodes.length - 1} onClick={() => setEpisodeIdx(episodeIdx + 1)}
                    className="rounded-full bg-[var(--surface2)] px-5 py-2.5 font-semibold disabled:opacity-40">Next episode</button>
                </div>
              </section>
            )}

            {detail.data.similar.length > 0 && (
              <section className="mt-8">
                <h2 className="font-display text-lg font-extrabold">Similar movies</h2>
                <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
                  {detail.data.similar.map((s) => <PosterCard key={s.key} t={s} onSelect={props.onSelect} />)}
                </div>
              </section>
            )}

          </>
        )}
      </div>
    </div>
  );
}

function DownloadsView({ setNotice }: { setNotice: (s: string) => void }) {
  useDownloadTick();
  const queryClient = useQueryClient();
  const library = useQuery({ queryKey: ["library"], queryFn: () => api.getLibrary({}) });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteDownload({ id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["library"] }),
    onError: () => setNotice("Could not remove that download."),
  });
  const rows = library.data?.downloads ?? [];
  return (
    <div className="px-4 pt-4 lg:px-8">
      <h1 className="font-display text-3xl font-black">Downloads</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--dim)]">
        Only public-domain/CC files can be downloaded. Pause and resume work while this tab stays open;
        finished files save to your device.
      </p>
      {library.isPending && <p className="mt-6 text-sm text-[var(--dim)]">Loading downloads…</p>}
      {rows.length === 0 && !library.isPending && (
        <div className="mt-10 rounded-3xl bg-[var(--surface)] p-8 text-center">
          <Download className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <p className="font-display mt-3 text-lg font-bold">No downloads yet</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Open any playable classic and tap Download — low-data copies save space and data.</p>
        </div>
      )}
      <div className="mt-6 space-y-3">
        {rows.map((d) => {
          const active = activeDownloads.get(d.id);
          const status = active?.status ?? d.status;
          const pct = active && active.total ? (active.received / active.total) * 100 : d.progressPct;
          const size = active?.total || d.size;
          return (
            <div key={d.id} className="flex gap-4 rounded-3xl bg-[var(--surface)] p-4">
              {d.poster
                ? <img src={d.poster} alt="" loading="lazy" className="h-24 w-16 shrink-0 rounded-2xl object-cover" />
                : <span className="grid h-24 w-16 shrink-0 place-items-center rounded-2xl bg-[var(--surface2)]"><Film className="h-6 w-6" /></span>}
              <div className="min-w-0 flex-1">
                <p className="font-display truncate font-bold">{d.title}</p>
                <p className="text-xs capitalize text-[var(--dim)]">
                  {status}{size ? ` · ${(size / 1048576).toFixed(0)} MB` : ""} · {new Date(d.createdAt).toLocaleDateString()}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-label={`Download progress for ${d.title}`}>
                  <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <p className="mt-1 text-xs tabular-nums text-[var(--dim)]">{pct.toFixed(0)}%</p>
                <div className="mt-2 flex flex-wrap gap-2 text-sm font-semibold">
                  {active && status === "downloading" && (
                    <button type="button" className="flex items-center gap-1 rounded-full bg-[var(--surface2)] px-4 py-2"
                      onClick={() => { active.status = "paused"; active.controller?.abort(); }}>
                      <Pause className="h-4 w-4" />Pause
                    </button>
                  )}
                  {active && (status === "paused" || status === "failed") && (
                    <button type="button" className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2 text-[var(--on-accent)]"
                      onClick={() => void runDownload(active)}>
                      <Play className="h-4 w-4" />{status === "failed" ? "Retry" : "Resume"}
                    </button>
                  )}
                  {active && status !== "complete" && status !== "cancelled" && (
                    <button type="button" className="rounded-full bg-[var(--surface2)] px-4 py-2"
                      onClick={() => { active.status = "cancelled"; active.chunks = []; active.controller?.abort(); notifyDownloads(); }}>
                      Cancel
                    </button>
                  )}
                  {!active && status !== "complete" && (
                    <a href={d.url} target="_blank" rel="noreferrer" className="rounded-full bg-[var(--accent)] px-4 py-2 text-[var(--on-accent)]">
                      Download file directly
                    </a>
                  )}
                  <button type="button" aria-label={`Remove ${d.title} from download history`}
                    className="flex items-center gap-1 rounded-full bg-[var(--surface2)] px-4 py-2" onClick={() => remove.mutate(d.id)}>
                    <Trash2 className="h-4 w-4" />Remove
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LibraryView({ onSelect, onPlay, goHome }: {
  onSelect: (t: Title) => void; onPlay: (t: Title) => void; goHome: () => void;
}) {
  const queryClient = useQueryClient();
  const library = useQuery({ queryKey: ["library"], queryFn: () => api.getLibrary({}) });
  const clear = useMutation({
    mutationFn: (titleKey: string) => api.clearProgress({ titleKey }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["library"] });
      void queryClient.invalidateQueries({ queryKey: ["home"] });
    },
  });
  const data = library.data;
  const empty = data && data.watchlist.length + data.favorites.length + data.continueWatching.length + data.history.length === 0;
  return (
    <div className="rise pt-4">
      <div className="px-4 lg:px-8">
        <h1 className="font-display text-3xl font-black">My Library</h1>
        <p className="mt-1 text-sm text-[var(--dim)]">Watchlist, favorites, continue watching and history — saved across sessions.</p>
      </div>
      {library.isPending && <p className="px-4 pt-6 text-sm text-[var(--dim)] lg:px-8">Loading your library…</p>}
      {empty && (
        <div className="mx-4 mt-8 rounded-3xl bg-[var(--surface)] p-8 text-center lg:mx-8">
          <Bookmark className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <p className="font-display mt-3 text-lg font-bold">Your library is empty</p>
          <p className="mt-1 text-sm text-[var(--dim)]">Tap Watchlist or Favorite on any title and it will live here.</p>
          <button type="button" onClick={goHome} className="mt-5 rounded-full bg-[var(--accent)] px-6 py-2.5 font-display font-extrabold text-[var(--on-accent)]">Browse films</button>
        </div>
      )}
      {data && data.continueWatching.length > 0 && (
        <section className="mt-6 px-4 lg:px-8">
          <h2 className="font-display text-lg font-extrabold">Continue Watching</h2>
          <div className="mt-3 space-y-3">
            {data.continueWatching.map((c) => (
              <div key={c.title.key} className="flex items-center gap-4 rounded-3xl bg-[var(--surface)] p-3">
                {c.title.poster && <img src={c.title.poster} alt="" loading="lazy" className="h-20 w-14 rounded-2xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="font-display truncate font-bold">{c.title.title}</p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                    <div className="h-full bg-[var(--accent)]" style={{ width: `${c.duration ? Math.min(100, (c.position / c.duration) * 100) : 0}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    {Math.floor(c.position / 60)} of {Math.floor(c.duration / 60)} min{c.episodeLabel ? ` · ${c.episodeLabel}` : ""}
                  </p>
                </div>
                <button type="button" onClick={() => onPlay(c.title)}
                  className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2.5 font-display font-extrabold text-[var(--on-accent)]">
                  <Play className="h-4 w-4 fill-current" />Resume
                </button>
                <button type="button" aria-label={`Remove ${c.title.title} from continue watching`}
                  onClick={() => clear.mutate(c.title.key)} className="rounded-full bg-[var(--surface2)] p-2.5">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {data && data.watchlist.length > 0 && (
        <Row heading="Watchlist">{data.watchlist.map((t) => <PosterCard key={t.key} t={t} onSelect={onSelect} />)}</Row>
      )}
      {data && data.favorites.length > 0 && (
        <Row heading="Favorites">{data.favorites.map((t) => <PosterCard key={t.key} t={t} onSelect={onSelect} />)}</Row>
      )}
      {data && data.watchlist.some((t) => t.kind === "tv") && (
        <Row heading="Saved TV Shows">
          {data.watchlist.filter((t) => t.kind === "tv").map((t) => <PosterCard key={`tv-${t.key}`} t={t} onSelect={onSelect} />)}
        </Row>
      )}
      {data && data.history.length > 0 && (
        <Row heading="Recently Watched">
          {data.history.map((h, i) => <PosterCard key={`${h.title.key}-${i}`} t={h.title} onSelect={onSelect} />)}
        </Row>
      )}
      {data && data.downloads.length > 0 && (
        <div className="px-4 pt-8 text-sm text-[var(--dim)] lg:px-8">
          {data.downloads.filter((d) => d.status === "complete").length} downloaded file(s) in your history — see the Downloads tab.
        </div>
      )}
    </div>
  );
}

function ProfileView(props: {
  lowData: boolean; setLowData: (b: boolean) => void;
  theme: string; setTheme: (s: string) => void;
  status: HomeData["status"] | undefined;
  refresh: ReturnType<typeof useMutation<{ status: HomeData["status"]; count: number }, Error, void>>;
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-4 lg:px-8">
      <h1 className="font-display text-3xl font-black">Profile</h1>
      <p className="mt-1 text-sm text-[var(--dim)]">Your playback and appearance settings.</p>

      <section className="mt-6 rounded-3xl bg-[var(--surface)] p-5">
        <h2 className="font-display text-lg font-extrabold">Playback settings</h2>
        <div className="mt-4 space-y-3">
          <label className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface2)] px-4 py-3">
            <span><span className="font-semibold">Low-data mode</span>
              <span className="block text-xs text-[var(--dim)]">Prefer 512Kb Archive servers and low-data downloads.</span></span>
            <input type="checkbox" aria-label="Low-data mode" checked={props.lowData}
              onChange={(e) => props.setLowData(e.target.checked)} className="h-6 w-6 accent-[var(--accent)]" />
          </label>
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface2)] px-4 py-3">
            <span className="font-semibold">Theme</span>
            <div className="flex gap-2">
              {(["dark", "light"] as const).map((th) => (
                <button key={th} type="button" aria-pressed={props.theme === th} onClick={() => props.setTheme(th)}
                  className={`flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold capitalize ${props.theme === th ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"}`}>
                  {th === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}{th}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-3xl bg-[var(--surface)] p-5">
        <h2 className="font-display text-lg font-extrabold">Catalogue</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Playable films are public-domain/CC copies from the Internet Archive. TV discovery is via TVmaze.
          The catalogue refreshes daily; you can also refresh it now.
        </p>
        <button type="button" disabled={props.refresh.isPending} onClick={() => props.refresh.mutate()}
          className="mt-4 flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 font-display font-extrabold text-[var(--on-accent)]">
          <RefreshCw className={`h-4 w-4 ${props.refresh.isPending ? "animate-spin" : ""}`} />
          {props.refresh.isPending ? "Refreshing…" : "Refresh catalogue"}
        </button>
        {props.status && <RefreshStatusLine status={props.status} mutation={props.refresh} className="mt-3 text-sm text-[var(--dim)]" />}
      </section>
    </div>
  );
}

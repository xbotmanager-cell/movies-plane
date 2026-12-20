import {
defineAction,
refreshData,
refreshStatus,
refreshStatusSchema,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { and, desc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const CATALOGUE_KEY = "catalogue";

const titleSchema = z.object({
  key: z.string(),
  source: z.string(),
  externalId: z.string(),
  kind: z.string(),
  title: z.string(),
  year: z.number().nullable(),
  poster: z.string().nullable(),
  backdrop: z.string().nullable(),
  overview: z.string().nullable(),
  genres: z.array(z.string()),
  rating: z.number().nullable(),
  ratingScale: z.number(),
  popularity: z.number(),
  licence: z.string().nullable(),
  licenceUrl: z.string().nullable(),
  categories: z.array(z.string()),
  playable: z.boolean(),
  downloadable: z.boolean(),
  featured: z.boolean(),
  runtime: z.string().nullable(),
  creator: z.string().nullable(),
});
type TitleOut = z.infer<typeof titleSchema>;

type TitleRow = typeof schema.titles.$inferSelect;

function parseList(s: string): string[] {
  try {
    const v: unknown = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function rowToTitle(r: TitleRow): TitleOut {
  return {
    key: `${r.source}:${r.externalId}`,
    source: r.source,
    externalId: r.externalId,
    kind: r.kind,
    title: r.title,
    year: r.year,
    poster: r.poster,
    backdrop: r.backdrop,
    overview: r.overview,
    genres: parseList(r.genres),
    rating: r.rating,
    ratingScale: r.ratingScale,
    popularity: r.popularity,
    licence: r.licence,
    licenceUrl: r.licenceUrl,
    categories: parseList(r.categories),
    playable: r.playable === 1,
    downloadable: r.downloadable === 1,
    featured: r.featured === 1,
    runtime: r.runtime,
    creator: r.creator,
  };
}

function snapshotTitle(s: string): TitleOut | null {
  try {
    const parsed = titleSchema.safeParse(JSON.parse(s));
    if (!parsed.success) return null;
    return parsed.data.source === "archive" || parsed.data.source === "tvmaze" ? parsed.data : null;
  } catch {
    return null;
  }
}

// ---------- Internet Archive (rights-filtered) ----------

const GENRES = [
  "action", "adventure", "animation", "comedy", "documentary", "drama", "horror",
  "mystery", "romance", "science fiction", "thriller", "western", "crime", "fantasy", "musical", "war",
];
const BLOCKED_WORDS =
  /\b(sex|nudist|nudity|erotic|porn|exploitation|burlesque|striptease|adult film|doblada|doblado|subtitulado|en espa)/i;

function licenceLabel(url: string | undefined): string | null {
  if (!url) return null;
  const u = url.toLowerCase();
  if (u.includes("publicdomain/zero")) return "CC0";
  if (u.includes("publicdomain")) return "Public Domain";
  if (/licenses\/by\//.test(u)) return "CC BY";
  return null;
}

interface IaDoc {
  identifier?: string;
  title?: string | string[];
  date?: string;
  licenseurl?: string;
  downloads?: number;
  avg_rating?: number;
  description?: string | string[];
  creator?: string | string[];
  subject?: string | string[];
  runtime?: string;
}

function cleanTitle(t: string): string {
  return t
    .replace(/_/g, " ")
    .replace(/\s*\(complete & clearer\)\s*/i, " ")
    .replace(/\s*DVD quality\s*/i, "")
    .replace(/\s*iPod and Flash video versions\s*/i, "")
    .replace(/\s*\(?\bFULL HD\b\)?\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function iaDocToTitle(doc: IaDoc, category: string, kind: string): TitleOut | null {
  if (!doc.identifier || !doc.title) return null;
  const licence = licenceLabel(doc.licenseurl);
  if (!licence) return null; // strict: PD / CC0 / CC BY only
  const year = doc.date ? Number(doc.date.slice(0, 4)) : null;
  if (year !== null && (!Number.isFinite(year) || year > 1977 || year < 1888)) return null;
  const subjects = (Array.isArray(doc.subject) ? doc.subject : doc.subject ? [doc.subject] : []).map(String);
  const title = cleanTitle(Array.isArray(doc.title) ? (doc.title[0] ?? "") : doc.title);
  if (BLOCKED_WORDS.test(title) || subjects.some((s) => BLOCKED_WORDS.test(s))) return null;
  const genres = GENRES.filter((g) => subjects.some((s) => s.toLowerCase().includes(g))).map((g) =>
    g.replace(/\b\w/g, (c) => c.toUpperCase()),
  );
  const desc = Array.isArray(doc.description) ? doc.description[0] : doc.description;
  const creator = Array.isArray(doc.creator) ? doc.creator.join(", ") : doc.creator;
  return {
    key: `archive:${doc.identifier}`,
    source: "archive",
    externalId: doc.identifier,
    kind,
    title,
    year: year && Number.isFinite(year) ? year : null,
    poster: `https://archive.org/services/img/${doc.identifier}`,
    backdrop: `https://archive.org/services/img/${doc.identifier}`,
    overview: desc ? desc.replace(/<[^>]+>/g, "").slice(0, 900) : null,
    genres,
    rating: typeof doc.avg_rating === "number" ? doc.avg_rating : null,
    ratingScale: 5,
    popularity: doc.downloads ?? 0,
    licence,
    licenceUrl: doc.licenseurl ?? null,
    categories: [category],
    playable: true,
    downloadable: true,
    featured: false,
    runtime: doc.runtime ?? null,
    creator: creator ?? null,
  };
}

async function iaSearch(
  query: string,
  sort: string,
  rows: number,
  start: number,
  signal?: AbortSignal,
): Promise<IaDoc[]> {
  const params = new URLSearchParams({ q: query, rows: String(rows), start: String(start), output: "json" });
  for (const f of ["identifier", "title", "date", "licenseurl", "downloads", "avg_rating", "description", "creator", "subject", "runtime", "publicdate"]) {
    params.append("fl[]", f);
  }
  params.append("sort[]", sort);
  const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, { signal });
  if (!res.ok) throw new Error(`Internet Archive search failed (${res.status})`);
  const data = (await res.json()) as { response?: { docs?: IaDoc[] }; error?: string };
  if (data.error) throw new Error("Internet Archive search is unavailable right now");
  return data.response?.docs ?? [];
}

const IA_BASE = "mediatype:movies AND licenseurl:*publicdomain*";
const IA_FEATURE = `${IA_BASE} AND collection:feature_films`;

const SLATE = [
  "Night of the Living Dead", "Charade", "His Girl Friday", "Carnival of Souls",
  "The Little Shop of Horrors", "Plan 9 from Outer Space", "Nosferatu", "The General", "Detour",
];

async function fetchCatalogue(signal: AbortSignal): Promise<TitleOut[]> {
  const byKey = new Map<string, TitleOut>();
  const add = (t: TitleOut | null) => {
    if (!t) return;
    const existing = byKey.get(t.key);
    if (existing) {
      existing.categories = [...new Set([...existing.categories, ...t.categories])];
      existing.featured = existing.featured || t.featured;
    } else {
      byKey.set(t.key, t);
    }
  };
  const jobs: Array<{ category: string; query: string; sort: string; rows: number; start?: number; kind?: string }> = [
    { category: "trending", query: IA_FEATURE, sort: "downloads desc", rows: 30 },
    { category: "popular", query: IA_FEATURE, sort: "downloads desc", rows: 30, start: 30 },
    { category: "latest", query: IA_FEATURE, sort: "date desc", rows: 24 },
    { category: "recentlyAdded", query: IA_FEATURE, sort: "publicdate desc", rows: 24 },
    { category: "topRated", query: `${IA_FEATURE} AND downloads:[3000 TO 999999999]`, sort: "avg_rating desc", rows: 24 },
    { category: "classicTv", query: `${IA_BASE} AND collection:classic_tv`, sort: "downloads desc", rows: 24, kind: "tv" },
    { category: "documentary", query: `${IA_BASE} AND collection:prelinger`, sort: "downloads desc", rows: 18 },
  ];
  for (const g of ["action", "adventure", "comedy", "horror", "science fiction", "romance", "animation", "documentary"]) {
    jobs.push({
      category: `genre:${g}`,
      query: `${IA_FEATURE} AND subject:(${g})`,
      sort: "downloads desc",
      rows: 18,
    });
  }
  const results = await Promise.allSettled(
    jobs.map((j) => iaSearch(j.query, j.sort, j.rows, j.start ?? 0, signal)),
  );
  results.forEach((r, idx) => {
    const job = jobs[idx];
    if (!job || r.status !== "fulfilled") return;
    for (const doc of r.value) add(iaDocToTitle(doc, job.category, job.kind ?? "movie"));
  });
  // Launch slate: verify each specific copy passes the rights filter
  for (const name of SLATE) {
    try {
      const docs = await iaSearch(
        `${IA_FEATURE} AND title:(${name})`,
        "downloads desc",
        8,
        0,
        signal,
      );
      const candidates = docs
        .map((d) => iaDocToTitle(d, "slate", "movie"))
        .filter((t): t is TitleOut => t !== null && t.title.toLowerCase().replace(/[^a-z0-9]/g, "").includes(name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12)));
      const match =
        candidates.find((t) => !/1080p|blu-?ray|4k/i.test(t.externalId + t.title)) ?? candidates[0];
      if (match) {
        match.featured = true;
        add(match);
      }
    } catch {
      // slate title unavailable this refresh; catalogue still ships
    }
  }
  // TVmaze popular TV (discovery)
  try {
    const pages = await Promise.all(
      [0, 1].map(async (p) => {
        const res = await fetch(`https://api.tvmaze.com/shows?page=${p}`, { signal });
        if (!res.ok) return [];
        return (await res.json()) as Array<Record<string, unknown>>;
      }),
    );
    const shows = pages.flat();
    shows.sort((a, b) => {
      const ra = ((a.rating as { average?: number } | null)?.average ?? 0) * 100 + ((a.weight as number) ?? 0);
      const rb = ((b.rating as { average?: number } | null)?.average ?? 0) * 100 + ((b.weight as number) ?? 0);
      return rb - ra;
    });
    for (const s of shows.slice(0, 48)) add(tvmazeToTitle(s, "popularTv"));
  } catch {
    // TV discovery degrades gracefully
  }
  if (byKey.size < 20) throw new Error("Catalogue sources returned too little data");
  return [...byKey.values()];
}

function stripHtml(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const clean = s.replace(/<[^>]+>/g, "").trim();
  return clean ? clean.slice(0, 900) : null;
}

function tvmazeToTitle(s: Record<string, unknown>, category: string): TitleOut | null {
  const id = s.id;
  const name = s.name;
  if (typeof id !== "number" || typeof name !== "string") return null;
  const image = s.image as { medium?: string; original?: string } | null;
  const rating = (s.rating as { average?: number | null } | null)?.average ?? null;
  const premiered = typeof s.premiered === "string" ? s.premiered : null;
  return {
    key: `tvmaze:${id}`,
    source: "tvmaze",
    externalId: String(id),
    kind: "tv",
    title: name,
    year: premiered ? Number(premiered.slice(0, 4)) : null,
    poster: image?.medium ?? null,
    backdrop: image?.original ?? image?.medium ?? null,
    overview: stripHtml(s.summary),
    genres: Array.isArray(s.genres) ? (s.genres as string[]) : [],
    rating,
    ratingScale: 10,
    popularity: typeof s.weight === "number" ? s.weight * 1000 : 0,
    licence: null,
    licenceUrl: null,
    categories: [category],
    playable: false,
    downloadable: false,
    featured: false,
    runtime: typeof s.averageRuntime === "number" ? `${s.averageRuntime} min` : null,
    creator: null,
  };
}

async function saveCatalogue(ctx: Ctx, titles: TitleOut[]): Promise<void> {
  const db = ctx.db<typeof schema>();
  const keep = titles;
  const statements: BatchItem<"sqlite">[] = [db.delete(schema.titles)];
  for (let i = 0; i < keep.length; i += 40) {
    statements.push(
      db.insert(schema.titles).values(
        keep.slice(i, i + 40).map((t) => ({
          source: t.source,
          externalId: t.externalId,
          kind: t.kind,
          title: t.title,
          year: t.year,
          poster: t.poster,
          backdrop: t.backdrop,
          overview: t.overview,
          genres: JSON.stringify(t.genres),
          rating: t.rating,
          ratingScale: t.ratingScale,
          popularity: t.popularity,
          licence: t.licence,
          licenceUrl: t.licenceUrl,
          categories: JSON.stringify(t.categories),
          playable: t.playable ? 1 : 0,
          downloadable: t.downloadable ? 1 : 0,
          featured: t.featured ? 1 : 0,
          runtime: t.runtime,
          creator: t.creator,
          updatedAt: new Date(),
        })),
      ),
    );
  }
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
}

const sourceSchema = z.object({
  label: z.string(),
  url: z.string(),
  format: z.string(), // mp4 | hls | ogg
  quality: z.string(),
  size: z.number(),
  downloadable: z.boolean(),
  lowData: z.boolean(),
});

export const Actions = {
  getHome: defineAction({
    description: "Returns the cached MOVIE PLANE catalogue rows, continue-watching, library keys and refresh status.",
    request: z.object({}),
    response: z.object({
      titles: z.array(titleSchema),
      continueWatching: z.array(
        z.object({ title: titleSchema, position: z.number(), duration: z.number(), episodeLabel: z.string().nullable() }),
      ),
      libraryKeys: z.array(z.object({ key: z.string(), kind: z.string() })),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      let rows = await db.select().from(schema.titles);
      if (!rows.some((r) => r.source === "archive" || r.source === "tvmaze")) {
        // First open: populate from lawful sources, then read again.
        await refreshData(ctx, CATALOGUE_KEY, {
          label: "catalogue",
          fetch: (signal) => fetchCatalogue(signal),
          save: (titles) => saveCatalogue(ctx, titles),
        }).catch(() => undefined);
        rows = await db.select().from(schema.titles);
      }
      const prog = await db.select().from(schema.progress).orderBy(desc(schema.progress.updatedAt)).limit(20);
      const lib = await db.select().from(schema.library);
      return {
        titles: rows.filter((r) => r.source === "archive" || r.source === "tvmaze").map(rowToTitle),
        continueWatching: prog.flatMap((p) => {
          const t = snapshotTitle(p.snapshot);
          return t && p.duration > 0 && p.position / p.duration < 0.95
            ? [{ title: t, position: p.position, duration: p.duration, episodeLabel: p.episodeLabel }]
            : [];
        }),
        libraryKeys: lib.map((l) => ({ key: l.titleKey, kind: l.kind })),
        status: await refreshStatus(ctx, CATALOGUE_KEY),
      };
    },
  }),

  refreshCatalogue: defineAction({
    description: "Re-fetches the rights-filtered Internet Archive catalogue and TVmaze TV discovery rows.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema, count: z.number(), detail: z.string().nullable() }),
    async handler(ctx) {
      let detail: string | null = null;
      const status = await refreshData(ctx, CATALOGUE_KEY, {
        label: "catalogue",
        timeoutMs: 120_000,
        fetch: async (signal) => {
          try {
            return await fetchCatalogue(signal);
          } catch (e) {
            detail = e instanceof Error ? e.message : String(e);
            throw e;
          }
        },
        save: async (titles) => {
          try {
            await saveCatalogue(ctx, titles);
          } catch (e) {
            detail = `save: ${e instanceof Error ? e.message : String(e)}`;
            throw e;
          }
        },
      }).catch(() => refreshStatus(ctx, CATALOGUE_KEY));
      const rows = await ctx.db<typeof schema>().select().from(schema.titles);
      ctx.invalidateQueries();
      return { status, count: rows.length, detail };
    },
  }),

  searchCatalogue: defineAction({
    description: "Searches playable Archive films and TVmaze shows/people, with filters and sorting.",
    request: z.object({
      query: z.string().max(120).default(""),
      kind: z.enum(["all", "movie", "tv"]).default("all"),
      genre: z.string().max(40).default(""),
      yearFrom: z.number().int().min(1888).max(2100).nullable().default(null),
      yearTo: z.number().int().min(1888).max(2100).nullable().default(null),
      minRating: z.number().min(0).max(10).default(0),
      sort: z.enum(["popularity", "newest", "rating"]).default("popularity"),
      page: z.number().int().min(0).max(20).default(0),
    }),
    response: z.object({
      results: z.array(titleSchema),
      people: z.array(z.object({ name: z.string(), image: z.string().nullable() })),
      note: z.string().nullable(),
    }),
    async handler(_ctx, args) {
      const results: TitleOut[] = [];
      const people: Array<{ name: string; image: string | null }> = [];
      let note: string | null = null;
      const q = args.query.trim();

      if (args.kind !== "tv") {
        try {
          const parts = [IA_FEATURE];
          if (q) {
            const esc = q.replace(/[()"]/g, " ");
            parts.push(`(title:(${esc}) OR creator:(${esc}) OR subject:(${esc}))`);
          }
          if (args.genre) parts.push(`subject:(${args.genre.toLowerCase()})`);
          if (args.yearFrom || args.yearTo) {
            parts.push(`date:[${args.yearFrom ?? 1888} TO ${args.yearTo ?? 1977}]`);
          }
          const sort =
            args.sort === "newest" ? "date desc" : args.sort === "rating" ? "avg_rating desc" : "downloads desc";
          const docs = await iaSearch(parts.join(" AND "), sort, 36, args.page * 36);
          for (const d of docs) {
            const t = iaDocToTitle(d, "search", "movie");
            if (t) results.push(t);
          }
        } catch {
          note = "Archive search is unavailable right now — showing other sources.";
        }
      }
      if (args.kind !== "movie" && q) {
        try {
          const [showsRes, peopleRes] = await Promise.all([
            fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`),
            fetch(`https://api.tvmaze.com/search/people?q=${encodeURIComponent(q)}`),
          ]);
          if (showsRes.ok) {
            const data = (await showsRes.json()) as Array<{ show: Record<string, unknown> }>;
            for (const item of data.slice(0, 24)) {
              const t = tvmazeToTitle(item.show, "search");
              if (t) results.push(t);
            }
          }
          if (peopleRes.ok) {
            const data = (await peopleRes.json()) as Array<{ person: Record<string, unknown> }>;
            for (const item of data.slice(0, 8)) {
              const img = item.person.image as { medium?: string } | null;
              if (typeof item.person.name === "string") {
                people.push({ name: item.person.name, image: img?.medium ?? null });
              }
            }
          }
        } catch {
          note = note ?? "TV search is unavailable right now.";
        }
      }
      const filtered = results.filter((t) => {
        if (args.genre && t.source !== "archive" && !t.genres.some((g) => g.toLowerCase() === args.genre.toLowerCase())) return false;
        if (args.yearFrom && (t.year === null || t.year < args.yearFrom)) return false;
        if (args.yearTo && (t.year === null || t.year > args.yearTo)) return false;
        if (args.minRating > 0) {
          if (t.rating === null) return false;
          const normalized = (t.rating / t.ratingScale) * 10;
          if (normalized < args.minRating) return false;
        }
        return true;
      });
      filtered.sort((a, b) =>
        args.sort === "newest"
          ? (b.year ?? 0) - (a.year ?? 0)
          : args.sort === "rating"
            ? (b.rating ?? 0) / b.ratingScale - (a.rating ?? 0) / a.ratingScale
            : b.popularity - a.popularity,
      );
      return { results: filtered, people, note };
    },
  }),

  getTitle: defineAction({
    description: "Full details for one title: playable lawful sources, subtitles, cast/episodes for TV, and similar titles.",
    request: z.object({ source: z.string().max(20), externalId: z.string().max(200) }),
    response: z.object({
      title: titleSchema,
      sources: z.array(sourceSchema),
      subtitles: z.array(z.object({ label: z.string(), url: z.string() })),
      cast: z.array(z.object({ name: z.string(), character: z.string(), image: z.string().nullable() })),
      episodes: z.array(
        z.object({
          id: z.number(), name: z.string(), season: z.number(), number: z.number().nullable(),
          airdate: z.string().nullable(), runtime: z.number().nullable(),
          image: z.string().nullable(), summary: z.string().nullable(), rating: z.number().nullable(),
        }),
      ),
      similar: z.array(titleSchema),
      watchUrl: z.string().nullable(),
      introEnd: z.number().nullable(),
      progress: z.object({ position: z.number(), duration: z.number() }).nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const key = `${args.source}:${args.externalId}`;
      const progRows = await db.select().from(schema.progress).where(eq(schema.progress.titleKey, key));
      const progress = progRows[0]
        ? { position: progRows[0].position, duration: progRows[0].duration }
        : null;
      const empty = { sources: [], subtitles: [], cast: [], episodes: [], similar: [], watchUrl: null, introEnd: null, progress };

      if (args.source === "archive") {
        const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(args.externalId)}`);
        if (!res.ok) throw new Error("Could not load this film from the Internet Archive.");
        const data = (await res.json()) as {
          metadata?: Record<string, unknown>;
          files?: Array<Record<string, string>>;
        };
        const meta = data.metadata ?? {};
        const licenceUrl = typeof meta.licenseurl === "string" ? meta.licenseurl : undefined;
        const licence = licenceLabel(licenceUrl);
        if (!licence) throw new Error("This copy does not carry a public-domain/CC licence we can stream.");
        const files = data.files ?? [];
        const mp4s = files
          .filter((f) => f.name && /\.mp4$/i.test(f.name))
          .map((f) => ({
            name: f.name as string,
            format: f.format ?? "",
            size: Number(f.size ?? 0),
            height: Number(f.height ?? 0),
            length: f.length ?? "",
          }))
          .sort((a, b) => b.height - a.height || b.size - a.size);
        const sources = mp4s.slice(0, 4).map((f, i) => {
          const low = /512kb/i.test(f.format) || /512kb/i.test(f.name);
          return {
            label: low ? "Archive Low-Data" : i === 0 ? "Archive Primary" : `Archive Server ${i + 1}`,
            url: `https://archive.org/download/${args.externalId}/${encodeURIComponent(f.name)}`,
            format: "mp4",
            quality: low ? "512Kb · low data" : f.height ? `${f.height}p` : f.format || "MP4",
            size: f.size,
            downloadable: true,
            lowData: low,
          };
        });
        const subtitles = files
          .filter((f) => f.name && /\.srt$/i.test(f.name))
          .slice(0, 3)
          .map((f, i) => ({
            label: i === 0 ? "Subtitles (Archive ASR)" : `Subtitles ${i + 1}`,
            url: `https://archive.org/download/${args.externalId}/${encodeURIComponent(f.name as string)}`,
          }));
        const posterFile = files
          .filter((f) => f.name && /\.jpg$/i.test(f.name) && !f.name.includes(".thumbs"))
          .sort((a, b) => Number(b.size ?? 0) - Number(a.size ?? 0))[0];
        const subjects = Array.isArray(meta.subject) ? (meta.subject as string[]) : meta.subject ? [String(meta.subject)] : [];
        const genres = GENRES.filter((g) => subjects.some((s) => s.toLowerCase().includes(g))).map((g) =>
          g.replace(/\b\w/g, (c) => c.toUpperCase()),
        );
        const dateStr = typeof meta.date === "string" ? meta.date : null;
        const title: TitleOut = {
          key,
          source: "archive",
          externalId: args.externalId,
          kind: "movie",
          title: cleanTitle(String(meta.title ?? args.externalId)),
          year: dateStr ? Number(dateStr.slice(0, 4)) : null,
          poster: posterFile?.name
            ? `https://archive.org/download/${args.externalId}/${encodeURIComponent(posterFile.name)}`
            : `https://archive.org/services/img/${args.externalId}`,
          backdrop: posterFile?.name
            ? `https://archive.org/download/${args.externalId}/${encodeURIComponent(posterFile.name)}`
            : `https://archive.org/services/img/${args.externalId}`,
          overview: stripHtml(Array.isArray(meta.description) ? meta.description[0] : meta.description),
          genres,
          rating: null,
          ratingScale: 5,
          popularity: 0,
          licence,
          licenceUrl: licenceUrl ?? null,
          categories: [],
          playable: sources.length > 0,
          downloadable: sources.length > 0,
          featured: false,
          runtime: mp4s[0]?.length ? `${Math.round(Number(mp4s[0].length) / 60)} min` : null,
          creator: Array.isArray(meta.creator) ? (meta.creator as string[]).join(", ") : typeof meta.creator === "string" ? meta.creator : null,
        };
        let similar: TitleOut[] = [];
        const genre = genres[0];
        if (genre) {
          try {
            const docs = await iaSearch(`${IA_FEATURE} AND subject:(${genre.toLowerCase()})`, "downloads desc", 14, 0);
            similar = docs
              .map((d) => iaDocToTitle(d, "similar", "movie"))
              .filter((t): t is TitleOut => t !== null && t.key !== key)
              .slice(0, 12);
          } catch { similar = []; }
        }
        return {
          ...empty,
          title,
          sources,
          subtitles,
          similar,
          watchUrl: `https://archive.org/details/${args.externalId}`,
        };
      }

      if (args.source === "tvmaze") {
        const id = args.externalId;
        const [showRes, epRes, castRes] = await Promise.all([
          fetch(`https://api.tvmaze.com/shows/${encodeURIComponent(id)}`),
          fetch(`https://api.tvmaze.com/shows/${encodeURIComponent(id)}/episodes`),
          fetch(`https://api.tvmaze.com/shows/${encodeURIComponent(id)}/cast`),
        ]);
        if (!showRes.ok) throw new Error("Could not load this show from TVmaze.");
        const show = (await showRes.json()) as Record<string, unknown>;
        const title = tvmazeToTitle(show, "detail");
        if (!title) throw new Error("Show not found.");
        const episodes = epRes.ok
          ? ((await epRes.json()) as Array<Record<string, unknown>>).map((e) => ({
              id: Number(e.id),
              name: String(e.name ?? "Episode"),
              season: Number(e.season ?? 1),
              number: typeof e.number === "number" ? e.number : null,
              airdate: typeof e.airdate === "string" ? e.airdate : null,
              runtime: typeof e.runtime === "number" ? e.runtime : null,
              image: (e.image as { medium?: string } | null)?.medium ?? null,
              summary: stripHtml(e.summary),
              rating: (e.rating as { average?: number | null } | null)?.average ?? null,
            }))
          : [];
        const cast = castRes.ok
          ? ((await castRes.json()) as Array<Record<string, unknown>>).slice(0, 16).map((c) => {
              const person = c.person as Record<string, unknown>;
              const character = c.character as Record<string, unknown>;
              return {
                name: String(person.name ?? ""),
                character: String(character.name ?? ""),
                image: (person.image as { medium?: string } | null)?.medium ?? null,
              };
            })
          : [];
        const network = show.network as { officialSite?: string } | null;
        const web = show.webChannel as { officialSite?: string } | null;
        return {
          ...empty,
          title,
          episodes,
          cast,
          watchUrl: network?.officialSite ?? web?.officialSite ?? (typeof show.url === "string" ? show.url : null),
        };
      }

      throw new Error("This title is no longer available.");
    },
  }),

  toggleLibrary: defineAction({
    description: "Adds or removes a title from the watchlist or favorites.",
    request: z.object({ kind: z.enum(["watchlist", "favorite"]), title: titleSchema }),
    response: z.object({ saved: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select().from(schema.library)
        .where(and(eq(schema.library.titleKey, args.title.key), eq(schema.library.kind, args.kind)));
      if (existing.length > 0) {
        await db.delete(schema.library).where(and(eq(schema.library.titleKey, args.title.key), eq(schema.library.kind, args.kind)));
        ctx.invalidateQueries();
        return { saved: false };
      }
      await db.insert(schema.library).values({
        titleKey: args.title.key,
        kind: args.kind,
        snapshot: JSON.stringify(args.title),
      });
      ctx.invalidateQueries();
      return { saved: true };
    },
  }),

  getLibrary: defineAction({
    description: "Watchlist, favorites, continue watching, history and downloads for the library and downloads screens.",
    request: z.object({}),
    response: z.object({
      watchlist: z.array(titleSchema),
      favorites: z.array(titleSchema),
      continueWatching: z.array(z.object({ title: titleSchema, position: z.number(), duration: z.number(), episodeLabel: z.string().nullable() })),
      history: z.array(z.object({ title: titleSchema, watchedAt: z.string() })),
      downloads: z.array(z.object({
        id: z.number(), titleKey: z.string(), title: z.string(), poster: z.string().nullable(),
        url: z.string(), fileName: z.string(), size: z.number(), status: z.string(),
        progressPct: z.number(), createdAt: z.string(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const lib = await db.select().from(schema.library).orderBy(desc(schema.library.id));
      const prog = await db.select().from(schema.progress).orderBy(desc(schema.progress.updatedAt)).limit(30);
      const hist = await db.select().from(schema.history).orderBy(desc(schema.history.id)).limit(40);
      const dls = await db.select().from(schema.downloads).orderBy(desc(schema.downloads.id)).limit(60);
      const pick = (kind: string) =>
        lib.filter((l) => l.kind === kind).flatMap((l) => {
          const t = snapshotTitle(l.snapshot);
          return t ? [t] : [];
        });
      return {
        watchlist: pick("watchlist"),
        favorites: pick("favorite"),
        continueWatching: prog.flatMap((p) => {
          const t = snapshotTitle(p.snapshot);
          return t ? [{ title: t, position: p.position, duration: p.duration, episodeLabel: p.episodeLabel }] : [];
        }),
        history: hist.flatMap((h) => {
          const t = snapshotTitle(h.snapshot);
          return t ? [{ title: t, watchedAt: h.watchedAt.toISOString() }] : [];
        }),
        downloads: dls.map((d) => ({
          id: d.id, titleKey: d.titleKey, title: d.title, poster: d.poster, url: d.url,
          fileName: d.fileName, size: d.size, status: d.status, progressPct: d.progressPct,
          createdAt: d.createdAt.toISOString(),
        })),
      };
    },
  }),

  saveProgress: defineAction({
    description: "Saves playback position for resume/continue-watching and logs watch history.",
    request: z.object({
      title: titleSchema,
      position: z.number().min(0),
      duration: z.number().min(0),
      episodeLabel: z.string().max(120).nullable().default(null),
      logHistory: z.boolean().default(false),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.progress).where(eq(schema.progress.titleKey, args.title.key));
      if (existing.length > 0) {
        await db.update(schema.progress)
          .set({ snapshot: JSON.stringify(args.title), position: args.position, duration: args.duration, episodeLabel: args.episodeLabel, updatedAt: new Date() })
          .where(eq(schema.progress.titleKey, args.title.key));
      } else {
        await db.insert(schema.progress).values({
          titleKey: args.title.key, snapshot: JSON.stringify(args.title),
          position: args.position, duration: args.duration, episodeLabel: args.episodeLabel,
        });
      }
      if (args.logHistory) {
        await db.insert(schema.history).values({ titleKey: args.title.key, snapshot: JSON.stringify(args.title) });
      }
      return { ok: true };
    },
  }),

  clearProgress: defineAction({
    description: "Removes a title from continue watching.",
    request: z.object({ titleKey: z.string().max(260) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().delete(schema.progress).where(eq(schema.progress.titleKey, args.titleKey));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordDownload: defineAction({
    description: "Creates or updates a download record (progress, pause, complete, failed, cancelled).",
    request: z.object({
      id: z.number().int().nullable().default(null),
      titleKey: z.string().max(260),
      title: z.string().max(300),
      poster: z.string().max(600).nullable().default(null),
      url: z.string().max(1200),
      fileName: z.string().max(300),
      size: z.number().int().min(0).default(0),
      status: z.enum(["queued", "downloading", "paused", "complete", "failed", "cancelled"]),
      progressPct: z.number().min(0).max(100).default(0),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.id) {
        await db.update(schema.downloads)
          .set({ status: args.status, progressPct: args.progressPct, size: args.size, updatedAt: new Date() })
          .where(eq(schema.downloads.id, args.id));
        return { id: args.id };
      }
      const [row] = await db.insert(schema.downloads).values({
        titleKey: args.titleKey, title: args.title, poster: args.poster, url: args.url,
        fileName: args.fileName, size: args.size, status: args.status, progressPct: args.progressPct,
      }).returning();
      if (!row) throw new Error("Could not record the download.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteDownload: defineAction({
    description: "Removes a download from history.",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await ctx.db<typeof schema>().delete(schema.downloads).where(eq(schema.downloads.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;

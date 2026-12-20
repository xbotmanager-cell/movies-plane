import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const titles = sqliteTable(
  "titles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source").notNull(), // archive | tvmaze
    externalId: text("external_id").notNull(),
    kind: text("kind").notNull(), // movie | tv
    title: text("title").notNull(),
    year: integer("year"),
    poster: text("poster"),
    backdrop: text("backdrop"),
    overview: text("overview"),
    genres: text("genres").notNull().default("[]"),
    rating: real("rating"),
    ratingScale: integer("rating_scale").notNull().default(10),
    popularity: integer("popularity").notNull().default(0),
    licence: text("licence"),
    licenceUrl: text("licence_url"),
    categories: text("categories").notNull().default("[]"),
    playable: integer("playable").notNull().default(0),
    downloadable: integer("downloadable").notNull().default(0),
    featured: integer("featured").notNull().default(0),
    sourceUrl: text("source_url"),
    rightsNote: text("rights_note"),
    introEnd: integer("intro_end"),
    runtime: text("runtime"),
    creator: text("creator"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("titles_source_external").on(t.source, t.externalId)],
);

export const library = sqliteTable("library", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  titleKey: text("title_key").notNull(),
  kind: text("kind").notNull(), // watchlist | favorite
  snapshot: text("snapshot").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const progress = sqliteTable("progress", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  titleKey: text("title_key").notNull(),
  snapshot: text("snapshot").notNull(),
  position: real("position").notNull().default(0),
  duration: real("duration").notNull().default(0),
  episodeLabel: text("episode_label"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const history = sqliteTable("history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  titleKey: text("title_key").notNull(),
  snapshot: text("snapshot").notNull(),
  watchedAt: integer("watched_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const downloads = sqliteTable("downloads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  titleKey: text("title_key").notNull(),
  title: text("title").notNull(),
  poster: text("poster"),
  url: text("url").notNull(),
  fileName: text("file_name").notNull(),
  size: integer("size").notNull().default(0),
  status: text("status").notNull().default("queued"), // queued|downloading|paused|complete|failed|cancelled
  progressPct: real("progress_pct").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const blocked = sqliteTable("blocked", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  titleKey: text("title_key").notNull(),
  title: text("title").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const playbackErrors = sqliteTable("playback_errors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  titleKey: text("title_key").notNull(),
  title: text("title").notNull(),
  sourceLabel: text("source_label").notNull(),
  message: text("message").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

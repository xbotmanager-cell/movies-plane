DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE titles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  external_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  year INTEGER,
  poster TEXT,
  backdrop TEXT,
  overview TEXT,
  genres TEXT NOT NULL DEFAULT '[]',
  rating REAL,
  rating_scale INTEGER NOT NULL DEFAULT 10,
  popularity INTEGER NOT NULL DEFAULT 0,
  licence TEXT,
  licence_url TEXT,
  categories TEXT NOT NULL DEFAULT '[]',
  playable INTEGER NOT NULL DEFAULT 0,
  downloadable INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  source_url TEXT,
  rights_note TEXT,
  intro_end INTEGER,
  runtime TEXT,
  creator TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX titles_source_external ON titles (source, external_id);
--> statement-breakpoint
CREATE TABLE library (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_key TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  position REAL NOT NULL DEFAULT 0,
  duration REAL NOT NULL DEFAULT 0,
  episode_label TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_key TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  watched_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_key TEXT NOT NULL,
  title TEXT NOT NULL,
  poster TEXT,
  url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'queued',
  progress_pct REAL NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE blocked (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_key TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE playback_errors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_key TEXT NOT NULL,
  title TEXT NOT NULL,
  source_label TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

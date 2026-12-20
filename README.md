# MOVIE PLANE

A premium, cinematic movie and TV streaming platform — mobile-first, dark by
default, with a custom video player and a personal library.

## What's inside

- **Home** — rotating featured hero, trending / latest / popular / top-rated
  rows, genre rows, a low-data row for mobile data, and continue watching.
- **Movies** — playable classic films with per-title licence labels.
- **TV Shows** — series discovery with seasons, episodes and cast, plus
  playable classic TV.
- **Custom player** — server/quality switching with automatic fallback,
  subtitles, playback speed, picture-in-picture, fullscreen, keyboard and
  touch controls, and resume where you left off.
- **Downloads** — progress, pause/resume and cancel, only where the
  title's licence permits downloading.
- **Library** — watchlist, favorites, continue watching and watch history,
  persisted across sessions.
- **Search** — titles, people and genres, with filters and sorting.
- **Profile** — playback settings (theme, low-data mode) and catalogue
  refresh.

## Content sources

- **Internet Archive** — playable films are strictly rights-filtered
  public-domain / CC0 / CC BY copies. The licence for each title is stored
  and shown in the interface, and downloads are offered only for those
  titles.
- **TVmaze** — TV discovery metadata (seasons, episodes, cast, ratings).
  TVmaze data is CC BY-SA; episodes link out to the official site where
  playback is not rights-cleared in-app.

Both sources are keyless.

## Tech stack

- React 19 + TypeScript client (`client/src/`)
- Typed server actions (`server/src/actions.ts`) with a Drizzle/SQLite
  schema (`server/src/schema.ts`) and SQL migrations (`drizzle/`)
- Tailwind CSS v4, Lucide icons, TanStack Query

## Project layout

```
client/
  index.html
  build.mjs
  src/
    App.tsx       screens, navigation, rows, details, library, profile
    player.tsx    custom video player
    api.ts        typed RPC client for the server actions
    main.tsx      entry point
    theme.css     design tokens and themes
server/
  src/
    actions.ts    catalogue refresh, search, title details, library,
                  progress and download records
    schema.ts     database tables
drizzle/          SQL migrations
space.json        app metadata
package.json      dependencies and scripts
```

## Running it

MOVIE PLANE is built as a Muse web artifact (a "space"): the
`@hatch/space-sdk` package that provides the action runtime, database and
client bundling is supplied by the Muse runtime and is not published on
npm, so a plain `bun install` outside that runtime will not resolve it.
Inside the runtime, the scripts in `package.json` build the client and
server bundles and run the typecheck:

```
bun run build
bun run typecheck
```

The catalogue is cached in the app database and refreshed from the sources
above; on first open it populates automatically.

# ADR 0001: Use static CSP worker file for mapbox-gl under Angular's esbuild builder

## Status
Accepted

## Context

After running `npm install` (which reinstalled `mapbox-gl` and invalidated Angular's
esbuild prebundle cache in `.angular/cache`), the map broke with the following error
in the browser console, thrown from inside the mapbox-gl worker thread:

```
3d8be894-f94d-4dab-9f70-9fbd5472281f:21496 Uncaught ReferenceError: __async is not defined
    at t.an.processTask (3d8be894-f94d-4dab-9f70-9fbd5472281f:21496:13)
    at 3d8be894-f94d-4dab-9f70-9fbd5472281f:21491:22
    at Tw.add (3d8be894-f94d-4dab-9f70-9fbd5472281f:20160:17)
    at t.an.receive (3d8be894-f94d-4dab-9f70-9fbd5472281f:21490:30)
processTask @ 3d8be894-f94d-4dab-9f70-9fbd5472281f:21496
(anonymous) @ 3d8be894-f94d-4dab-9f70-9fbd5472281f:21491
add @ 3d8be894-f94d-4dab-9f70-9fbd5472281f:20160
receive @ 3d8be894-f94d-4dab-9f70-9fbd5472281f:21490
Worker.postMessage
send @ mapbox-gl.js:24180
(anonymous) @ mapbox-gl.js:31267
send @ mapbox-gl.js:31267
constructor @ mapbox-gl.js:31262
constructor @ mapbox-gl.js:41792
_updateStyle @ mapbox-gl.js:52533
setStyle @ mapbox-gl.js:52521
constructor @ mapbox-gl.js:52190
(anonymous) @ fullscreen-map-page.component.ts:65
```

### Why this happens

Angular's `@angular-devkit/build-angular:application` builder (and `ng serve`) uses
esbuild to bundle the app, including dependency workers. `mapbox-gl-js` spins up a
web worker at runtime by blob-ifying its own bundled code. esbuild injects a shared
`__async` helper into chunks that use async/await-transpiled code, but when it
bundles mapbox-gl's worker entry point for this blob, the helper is not carried into
the worker's execution context — so the first `await`-based call inside the worker
(e.g. handling a style/tile request) throws `ReferenceError: __async is not defined`.

This is a known upstream incompatibility between esbuild-based bundlers and
mapbox-gl-js's dynamic worker bootstrapping, not a bug in this app's code:
- angular/angular-cli#27378 — "Cannot import mapbox worker with application builder"
- mapbox/mapbox-gl-js#13131 — "workerClass seems broken with angular 17's new application builder"

It can appear/disappear across sessions because it depends on esbuild's dependency
prebundle cache (`.angular/cache`): a stale cached bundle can mask the bug, and a
fresh `npm install` or cache clear regenerates the worker bundle and re-exposes it.

A separate, unrelated console error also shows up in the same context and can be
mistaken for part of this issue:

```
POST https://events.mapbox.com/events/v2?access_token=... net::ERR_BLOCKED_BY_CLIENT
```

This is just Mapbox's telemetry beacon being blocked by an ad blocker / privacy
extension in the browser. It has no effect on map functionality and is not addressed
by this ADR.

## Decision

Stop relying on esbuild to bundle mapbox-gl's worker dynamically. Instead, use
mapbox-gl's prebuilt static CSP worker bundle and point mapbox-gl at it directly via
`workerUrl`, so the worker never passes through esbuild's bundling/blob step:

1. Copy `node_modules/mapbox-gl/dist/mapbox-gl-csp-worker.js` (and its `.js.map`)
   into `public/`, which Angular already serves as a static asset directory.
2. Set `mapboxgl.workerUrl = '/mapbox-gl-csp-worker.js';` once, immediately after
   setting `mapboxgl.accessToken`, before any `new mapboxgl.Map(...)` is constructed.
   See `src/app/pages/fullscreen-map-page/fullscreen-map-page.component.ts`.

## Consequences

- The map works reliably regardless of esbuild's prebundle cache state.
- `mapbox-gl-csp-worker.js` is a manual static copy, not managed by the package
  manager. If `mapbox-gl` is upgraded, this file must be re-copied from the new
  `node_modules/mapbox-gl/dist/mapbox-gl-csp-worker.js` to stay in sync — a version
  mismatch between the main bundle and the worker file could reintroduce bugs.
- No build configuration changes were needed (no custom webpack/esbuild config),
  keeping the project on Angular's default `application` builder.

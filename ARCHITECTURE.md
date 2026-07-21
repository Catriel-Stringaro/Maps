# Architecture

## What this is

A small standalone Angular app (no NgModules, `bootstrapApplication` in [main.ts](src/main.ts)) that demonstrates interactive maps with Mapbox GL JS. It's a front-end-only demo: no backend, no HTTP calls, no shared state store — everything is local component state and hardcoded data, styled with Tailwind + daisyUI.

## Technologies

| Layer | Tech |
|---|---|
| Framework | Angular 19, fully standalone components, signal-based APIs |
| Maps | mapbox-gl 3.26.0 |
| Styling | Tailwind CSS 3 + daisyUI 4 (single theme: `night`) |
| Routing | Angular Router with `HashLocationStrategy` (URLs like `#/fullscreen`) |
| IDs | `uuid` v11 |
| Change detection | Zone.js (`provideZoneChangeDetection({ eventCoalescing: true })`), not zoneless |
| Build | `@angular-devkit/build-angular:application` (esbuild-based) |
| Secrets | `.env` → `scripts/set-envs.js` → generated (gitignored) `environment.ts` / `environment.development.ts` |

## Folder layout

```
src/app/
  app.component.ts          root shell: <app-navbar /> + <router-outlet />
  app.routes.ts              route table
  app.config.ts              providers (router, zone CD, HashLocationStrategy)
  maps/components/mini-map/  reusable non-interactive map
  pages/
    fullscreen-map-page/     full-viewport interactive map
    markers-page/            click-to-drop markers demo
    houses-page/             property listing, each card embeds a mini-map
  shared/components/navbar/  top nav, route-driven menu + page title
public/
  mapbox-gl-csp-worker.js    self-hosted mapbox worker (see ADR 0001)
scripts/set-envs.js          generates environment files from .env at build/dev time
docs/adr/                    architecture decision records
```

There is no `services/` folder — this app has no injectable service layer. State lives entirely in page-level component signals.

## Routes

`HashLocationStrategy` is used, so the app can be hosted anywhere statically (e.g. GitHub Pages) without server rewrite rules.

| Path | Component | Purpose |
|---|---|---|
| `fullscreen` | `FullscreenMapPageComponent` | Full-viewport interactive map with a zoom slider and live lat/lng readout |
| `markers` | `MarkersPageComponent` | Click the map to drop a colored marker; sidebar to fly to or delete markers |
| `houses` | `HousesPageComponent` | Grid of hardcoded property cards, each with an embedded read-only mini-map |
| `**` | — | Redirects to `fullscreen` |

## Workflow (how a map gets on screen)

1. `mapboxgl.accessToken` and `mapboxgl.workerUrl` are set at module scope in each page component that touches Mapbox, before any map is constructed.
2. The component's template has a container `div` referenced via a signal `viewChild<ElementRef>('map')`.
3. In `ngAfterViewInit`, the component awaits a short `setTimeout` (~80ms) before constructing `new mapboxgl.Map(...)` — a guard to make sure the container has real layout dimensions before Mapbox measures it.
4. The map instance is stored in a `signal<mapboxgl.Map | null>(null)`.
5. Map events (`zoomend`, `moveend`) write back into signals (`zoom`, `coordinates`); an `effect()` watches the `zoom` signal and calls `map.setZoom()` — a two-way sync between reactive Angular state and the imperative Mapbox API.
6. Controls (`FullscreenControl`, `NavigationControl`, `ScaleControl`) are added directly to the map instance.

Data flow is entirely local per page — nothing is fetched from a server; `HousesPageComponent`'s properties are a static in-memory `signal` array.

## Notable / clever things implemented

- **CSP-safe Mapbox worker** ([ADR 0001](docs/adr/0001-mapbox-gl-csp-worker.md)): rather than letting Angular's esbuild builder bundle Mapbox's worker (which breaks with `__async is not defined` after cache invalidation), the app points `mapboxgl.workerUrl` at a static, pre-built worker file served from `public/`. Sidesteps an upstream esbuild/mapbox-gl incompatibility entirely.
- **Signals driving an imperative third-party API**: `FullscreenMapPageComponent` uses `effect()` to translate `zoom` signal changes into `map.setZoom()` calls, and Mapbox's own events flow back into signals — a clean bidirectional bridge between Angular reactivity and a non-Angular library.
- **Signal-based view queries and inputs throughout**: `viewChild()`, `input()`, and `input.required()` are used instead of the decorator-based `@ViewChild`/`@Input()`, keeping the whole codebase on Angular's newer signal primitives.
- **Reusable presentational map component**: `MiniMapComponent` takes `lngLat`/`zoom` as signal inputs, renders a fixed-size, non-interactive, marker-only map — reused per card in `HousesPageComponent` without any duplicated Mapbox setup logic beyond the token/workerUrl lines.
- **`toSignal()` migration example left in place**: `NavbarComponent` derives the current page title from `router.events` twice — once as an Observable (`pageTitle$`, actually bound in the template via `async`) and once as a `Signal` via `toSignal()` (defined but unused) — worth using as the template if/when the Observable version is retired.
- **Secrets kept out of source control**: `scripts/set-envs.js` reads `MAPBOX_KEY` from a gitignored `.env` and generates the gitignored `environment*.ts` files consumed via Angular's standard `fileReplacements` mechanism, rather than committing the Mapbox key.
- **Strict TypeScript and Angular compiler settings**: `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, plus Angular's strict templates/injection/input-access-modifier checks — catches a wider class of bugs at compile time than the CLI defaults.

## Known gaps / things to watch

- No services, no shared state store — fine at this size, but adding a second data source (e.g. real houses API) will need a proper service layer.
- `index.html` loads mapbox-gl's CSS from the CDN at v3.9.2 while the JS comes from the npm package at v3.26.0 — versions should be aligned to avoid subtle CSS/JS drift.
- `mapbox-gl-csp-worker.js` in `public/` is a manual copy, not managed by npm — must be re-copied from `node_modules/mapbox-gl/dist/` whenever `mapbox-gl` is upgraded (see ADR 0001).
- No test coverage beyond the default `app.component.spec.ts`.

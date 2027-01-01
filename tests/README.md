# Chromium smoke test

The project has no server requirement in production. The test runs against a local Vite preview server. Optional: install Python playwright and Pillow, then install Chromium with `python -m playwright install chromium`.

```sh
npm ci
npm run build
npm run preview -- --port 4173
# in a second terminal:
python tests/smoke.py
python tests/advanced.py
```

Set `CHROMIUM_PATH` to use an existing Chrome/Chromium executable, and `TEST_URL` to override the local URL. Test images and exports are written to a temporary directory, not shipped or saved in the app.

## V1.1 asset/shape regression

```sh
python tests/asset_pipeline.py
python tests/shapes.py
```

The asset pipeline test seeds a genuine version-1 IndexedDB schema and original image Blob before opening v1.1. You can optionally set `V1_URL` to an actual previous production build served from the same origin as `TEST_URL` (different paths) to test migration from the original editor itself. The shape test checks all twelve presets and exported PNG/ZIP plus the Penpot fixed SVG asset's rendered pixels.

## v1.2 editing regression

```sh
python tests/editing_v12.py
```

Checks independent flow styles, free text and direct canvas editing, pointer/numeric resizing, persistent aspect lock, rotated alignment, lock/hide, clone/copy/paste, basic shapes, flip, actual PNG pixels and persisted state.


## v2.0 A/B performance regression

Run against two **production builds**: baseline v1.5 (`b06bcdb1f543b82121b4ab7439d5780075678bc2`) and candidate v2.0. In separate checkouts, install dependencies with `npm ci`, run `npm run build`, then serve the two `dist` folders on separate local ports:

```sh
python -m http.server 4173 --bind 127.0.0.1 --directory path/to/v1.5/dist
python -m http.server 4174 --bind 127.0.0.1 --directory path/to/v2.0/dist
# in a third terminal:
python -m playwright install chromium webkit
TEST_ENGINE=chromium PERF_OUTPUT=.test/chromium.json python tests/performance.py
TEST_ENGINE=webkit PERF_OUTPUT=.test/webkit.json python tests/performance.py
```

Set `BASELINE_URL` / `CANDIDATE_URL` if needed. Run sequentially without concurrent browser workloads. The test uses fresh browser profiles, a generated 30-slide/150-layer draft, a 36-frame drag workload, 6-slide PNG ZIP export, cache invalidation after edit, and decoded PNG pixel hashes. Actual output must remain correct. `performance-v2-results.json` contains the raw measurements from Chromium and Linux WPE WebKit using an iPhone 13 viewport/touch emulation; it is not a physical iPhone Safari benchmark. Timing and browser resource counts vary by machine.

## v2.1 Penpot template regression

`python tests/penpot_templates.py` opens a source Penpot deck, checks native text and source coordinates, verifies both new graphic categories, imports a synthetic matching private pack, verifies original image-slot rehydration and PNG pixels, and reloads to check persistence. No test fixture includes a third-party private image.

## v2.2 private cloud asset import

`node tests/private_cloud.mjs` tests the read-only GitHub client using mock responses. Optional `PRIVATE_PACK_PATH` validates reassembly of the entire actual ZIP without publishing private fixtures. It checks repo privacy, commit pinning, chunk/full SHA-256, authorization errors, corrupt data and offline cache readiness. A real GitHub authentication test requires a user-owned fine-grained Contents: read-only token.

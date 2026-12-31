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

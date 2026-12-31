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

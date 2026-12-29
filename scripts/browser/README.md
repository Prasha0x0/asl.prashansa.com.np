# Reproduce the synthetic detector comparison

Use the verified public dataset described in the root README. Run from the repo root with the Python environment installed. A single headless Chromium process runs the comparison over loopback. All model and runtime assets are served locally.

```sh
npm ci --prefix scripts/browser
(cd scripts/browser && npx playwright-core install chromium)
mkdir -p data/scenes
uv run python scripts/browser/fixtures.py data/letters data/scenes
bash scripts/browser/stage.sh data/scenes
node scripts/browser/run.mjs data/scenes data/detectors.json
```

To use an installed Chromium, set CHROMIUM_PATH to its executable. Each public cutout appears once with a hand and once as a matched empty scene. Three background colors include seeded noise. Half the scenes have a drawn face. The first 12 letters or digits supply the calibration scenes. The remaining 24 supply the comparison. A localization hit needs IoU of at least 0.5 against the pasted foreground extent. Undetected hands contribute zero to mean IoU.

All four classifier graphs also have a WASM smoke test with a deterministic input. This covers half-precision operator support in Chromium. Native ONNX Runtime supplies the reference logits.

```sh
cp models/*.onnx scripts/browser/check-classifiers.mjs data/scenes/
uv run python scripts/browser/reference.py data/scenes/reference.json
node scripts/browser/run.mjs data/scenes data/browser-classifiers.json check-classifiers.mjs
```

Use the expansion in the detector result with the square-crop function in `site/hand-crop.mjs`. The classifier test uses the same one-thread WASM distribution as the detector.

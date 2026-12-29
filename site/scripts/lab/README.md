# ASL letter lab

The static route is `/lab/`. The standalone page provides the document, title and main landmark. Import `src/lab/Lab.astro` into a shared layout with its own main landmark to use the same lab there. The component includes its external script and stylesheet. Run Astro from the site directory. Keep Astro's generated JavaScript and CSS external.

## Dependencies and build

The lab uses `onnxruntime-web@1.22.0` and `@mediapipe/tasks-vision@0.10.17`. The latter version produced the saved world landmarks. Use the site's Astro installation (kit version 7.5.0). Browser tests and pose extraction use `playwright-core@1.66.1` with its matching Chromium. Set `CHROMIUM_PATH` only to select a separately installed browser. The hand viewer uses the browser canvas and has no rendering package.

From the site directory, run `node scripts/lab/stage.mjs dist` after the static build and before validating headers and URLs. For Astro development the same script accepts `public` as its destination. Keep those generated vendor files out of commits. The script also writes `/lab/sizes.json` with uncompressed byte counts from the installed runtime and model files. Cached and compressed transfers can be smaller.

| Static path | Source or purpose |
| --- | --- |
| `/lab/` | Astro's static document |
| `/lab/lab.css`, `/lab/{lab,math,poses,inference,hand-film}.mjs` | Lab styles and browser modules |
| `/lab/{gallery,poses}.json`, `/lab/samples/*` | Public specimen data, inputs, measured maps and joint coordinates |
| `/lab/reader.onnx` | Fine-tuned MyArch with four extra graph outputs, 411,254 bytes |
| `/lab/landmark-crop.mjs` | Staged unchanged from the site's hand-crop helper |
| `/lab/vendor/ort.wasm.min.mjs`, `/lab/vendor/ort-wasm-simd-threaded.{mjs,wasm}` | Plain WASM distribution. Runtime sets one thread and disables the proxy worker |
| `/lab/vendor/vision_bundle.mjs`, `/lab/vendor/vision_wasm_{internal,nosimd_internal}.{js,wasm}` | Local MediaPipe CPU implementation |
| `/models/hand_landmarker.task`, `/models/hand-detector.onnx` | Host serves the original files from the repository's models directory |
| `/fonts/newsreader.woff2`, `/fonts/manrope.woff2` | Host's local typefaces |

## Headers

Use HTTPS or loopback for camera access. Apply the following policy to both the lab document URL and its index.html alias. The static verification server in this directory serves this policy.

```http
Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; worker-src 'none'; form-action 'none'
Permissions-Policy: camera=(self), microphone=(), geolocation=()
X-Content-Type-Options: nosniff
```

Keep camera disabled and omit the WASM exception on other documents. Ensure the host emits a single effective policy on the lab document. Two CSP headers intersect, so a stricter wildcard policy can still block the runtime. Serve JavaScript modules as `text/javascript`, WASM as `application/wasm`, JSON as `application/json`, and models as `application/octet-stream`.

## Checks

Run these commands from the site directory. The browser fixture requires Python with Pillow and an ffmpeg executable. The independent gallery verification also requires NumPy and CPU ONNX Runtime. Use a temporary directory for the fake video.

```sh
node --test scripts/lab/lab.test.mjs ../tests/hand-crop.test.mjs
python scripts/lab/verify-gallery.py
python scripts/lab/make-camera.py "${TMPDIR:-/tmp}/asl-camera.y4m"
node scripts/lab/serve.mjs dist 4173
```

With the static server running, run the following in another terminal.

```sh
node scripts/lab/browser.mjs http://127.0.0.1:4173/lab/ "${TMPDIR:-/tmp}/asl-camera.y4m" public/lab/samples/own-a-1.png
node scripts/lab/browser-fallback.mjs http://127.0.0.1:4173/lab/ "${TMPDIR:-/tmp}/asl-camera.y4m"
```

The full test checks all 48 browser rankings against the CPU record, local upload, no detector download before Start, both detectors with a real fake-camera stream, eight-frame smoothing, changing probabilities offline, zero requests while offline, track shutdown, denial, missing camera, missing WASM and CSP violations. The fallback suite separately checks all recorded samples, all poses, four viewport widths and the offline MediaPipe detector. Neither test asks for a physical camera. Run the site's axe and Lighthouse checks for `/lab/` against the integrated document.

## Data and reproducibility

The public gallery has 18 approved hand crops and 30 examples from the CC0 American Sign Language Dataset by Ayush Thakur. The adapted classifier's training script includes all the Kaggle examples. The 51-crop evaluation has separate aggregate records. The approved owner gallery has no per-image training manifest. The gallery is a set of examples, never a test score.

The instrumented ONNX file keeps the source weights and logits. It adds the post-ReLU output of each of the four convolutional blocks. For each block the gallery displays the channel with the strongest mean response, scaled by that channel's maximum. The film packs all 240 channels from one inference, normalized per channel. It holds that input and its scores together throughout playback. A new detected frame starts the next film. CPU verification compares the instrumented model to the original on every stored input and checks the recorded probabilities and map pixels.

To regenerate the joint data, run `node scripts/lab/extract-poses.mjs KAGGLE_DIRECTORY STAGED_VENDOR_DIRECTORY ../models/hand_landmarker.task public/lab/poses.json`. The extractor centers each crop on black and records the first complete set of 21 world landmarks per letter or an explicit null. The reader can rotate these estimated 3D positions. Neither J nor Z has a motion trajectory in a still.

To regenerate the gallery, use `python scripts/lab/prepare-samples.py ASL_INPUT_DIRECTORY` with ONNX, ONNX Runtime, NumPy and Pillow. The input directory must contain `public-crops` and `kaggle`. The script selects only the listed approved crops, strips image metadata and saves exact resized model inputs. A visitor's local file and camera frames are processed only in tab memory.

See the repository's DATA.md for attribution and licenses. MediaPipe uses Apache-2.0, ONNX Runtime uses MIT, and the project's YOLOv8n detector uses AGPL-3.0.

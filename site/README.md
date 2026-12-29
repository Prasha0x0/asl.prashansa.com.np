# ASL letters

Use Node 26 and run these commands in the site directory.

```sh
npm ci
npx playwright install --with-deps chromium
npm run verify
npm run preview
```

Open the local preview address. The build stages both hand detectors and the single-thread browser runtimes from the locked dependencies. The camera and the file picker process frames in the tab. The initial sample and all recorded maps also work with WebAssembly unavailable.

To run the live detector tests, install the repository’s Python environment and FFmpeg. Run `PYTHON=../.venv/bin/python npm run check-lab` after building. The suite uses a video made from public hand crops. It checks the live stream offline, both detectors and the camera track on Stop.

Use `npm run stills` to rebuild both sets of film images. See [the scene](src/scene/README.md) for the source photographs and map selection. The local release checks use the same static assets and route headers as the configured host. The Workers static asset configuration is in [wrangler.toml](wrangler.toml).

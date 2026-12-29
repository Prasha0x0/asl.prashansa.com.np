# Film capture

The live scene implements `seek(seconds)`, `resize(width, height)` and `dispose()`. The film player exposes `window.__film.seek(seconds)` on `/?film=0` after its first draw.

Decorative labels belong inside `.film-art` and must update from `seek`. The capture script screenshots that element with the poster and page controls hidden. Set `film.capture` in `site.config.mjs` to use another selector.

The refined stills bake in the pose and block labels. CSS hides their live counterparts while the stills are shown.

Run `npm run stills` to generate the refined stills and Open Graph image. Run `npm run card -- --out <directory>` with a current build to generate the card media.

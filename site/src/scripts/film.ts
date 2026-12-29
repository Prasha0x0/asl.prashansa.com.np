import config from '../../site.config.mjs';

interface Scene {
  seek(seconds: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
  setTheme?(dark: boolean): void;
  setQuality?(q: { pixelRatio: number; detail: number }): void;
}
declare global {
  interface Window {
    __film?: { seek(seconds: number): Promise<void> };
  }
}
const root = document.querySelector<HTMLElement>('#film')!;
const art = root.querySelector<HTMLElement>('.film-art')!;
const stills = art.querySelector<HTMLElement>('.film-stills')!;
const button = root.querySelector<HTMLButtonElement>('[data-play]')!;
const range = root.querySelector<HTMLInputElement>('input')!;
const heading = root.querySelectorAll<HTMLElement>('#film-title span');
const blockLabel = root.querySelector<HTMLElement>('.block-label')!;
const titles = [['The shape','of a letter.'],['Across','the fingers.'],['An open','angle.'],['Into the','square.'],
  ['At the','edges.'],['A wider','field.'],['Pieces of','the hand.'],['Sixteen','pixels wide.'],['One mean','per map.'],['A letter','emerges.'],['Back to','the hand.']];
const pose = root.querySelector<HTMLElement>('.pose-label')!;
const label = root.querySelector('output')!;
const cues = [...root.querySelectorAll<HTMLElement>('.film-cue')];
const { duration, chapters } = config.film;
const parameter = new URLSearchParams(location.search).get('film');
const capture = parameter !== null && parameter.trim() !== '' && Number.isFinite(Number(parameter));
const wrap = (t: number) => ((t % duration) + duration) % duration;
const key = config.slug + '-film';
function saved(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
let held = capture,
  paused = saved(key) === 'paused',
  globalPause = saved(config.slug + '-still') === '1';
let time = capture ? wrap(Number(parameter)) : 0,
  visible = false,
  ready = false,
  left = false;
let fallback = parameter === 'stills',
  building = false,
  generation = 0;
let canvas: HTMLCanvasElement | undefined, scene: Scene | undefined;
let raf = 0,
  previous = 0,
  lastDraw = 0,
  releaseTimer = 0,
  samples = 0,
  sampleTotal = 0,
  tier = 0;
const phone = matchMedia('(max-width: 639px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scheme = matchMedia('(prefers-color-scheme:dark)');
const dark = () =>
  document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : scheme.matches;
const active = () => ready && visible && !left && !document.hidden;
const playing = () => !paused && !held && !globalPause;
let current = -1;
let dataPromise: Promise<unknown> | undefined;
function updateCopy() {
  const i = chapters.findLastIndex((c) => time >= c.start);
  if (current !== i) {
    current = i;
    cues.forEach((cue, j) => (cue.hidden = j !== i));
    root.querySelector<HTMLElement>('.answer-share')!.hidden = chapters[i].id !== 'answer';
    label.textContent = chapters[i].label;
    heading.forEach((el,j) => el.textContent=titles[i][j]);
    const layer = i-3;
    blockLabel.hidden=layer<1 || layer>4;
    root.toggleAttribute('data-wall',!blockLabel.hidden);
    if(!blockLabel.hidden) blockLabel.textContent='Block '+layer+'  /  '+(8*2**layer)+' channels';
  }
  const poseName = time < 2.7 ? 'A' : time >= 3.7 && time <= 5.4 ? 'S' : time >= 6.8 && time < 8.2 ? 'L' : '';
  pose.hidden = !poseName;
  if (pose.textContent !== poseName) pose.textContent = poseName;
  if (stills.childElementCount) {
    const next = (i + 1) % chapters.length;
    const end = next === 0 ? duration : chapters[next].start;
    const fade = Math.min(0.35, (end - chapters[i].start) / 2);
    const blend = reduced.matches ? 0 : Math.max(0, 1 - (end - time) / fade);
    const posterTime = phone.matches ? config.film.poster.tall : config.film.poster.wide;
    for (const [j, img] of Array.from(stills.querySelectorAll('img')).entries()) {
      const poster = j === 0 && posterTime === chapters[0].still;
      // The responsive poster already supplies A. Preload the next distinct frame
      // shortly before its dissolve, leaving the initial paint free of hidden images.
      if (!poster && (j === i || (j === next && end - time < 1)) && !img.hasAttribute('src'))
        img.src = '/film/refined/' + img.dataset.chapter + (phone.matches ? '-phone' : '') + '.webp';
      let opacity = 0;
      if (!poster) {
        if (j === i) opacity = next === 0 && posterTime === chapters[0].still ? 1 - blend : 1;
        else if (j === next) opacity = blend;
      }
      const level = String(Math.round(opacity * 1000) / 1000);
      if (img.style.opacity !== level) img.style.opacity = level;
      const z = j === next ? '2' : '1';
      if (img.style.zIndex !== z) img.style.zIndex = z;
    }
  }
  range.value = String(time);
  range.setAttribute('aria-valuetext', time.toFixed(1) + ' seconds, ' + chapters[i].label);
}
function release() {
  generation++;
  const old = scene;
  scene = undefined;
  const oldCanvas = canvas;
  canvas = undefined;
  oldCanvas?.remove();
  try {
    old?.dispose();
  } catch {
    /* The context may already be lost. */
  }
  const gl = oldCanvas?.getContext('webgl2');
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  delete root.dataset.tier;
  if (!fallback) delete window.__film;
}
function useStills() {
  fallback = true;
  if (!stills.childElementCount)
    for (const chapter of chapters) {
      const img = new Image();
      img.alt = '';
      img.dataset.chapter = chapter.id;
      stills.append(img);
    }
  release();
  root.dataset.tier = 'stills';
  updateCopy();
}
phone.addEventListener('change', () => {
  [...stills.querySelectorAll('img')].forEach((img,i) => {
    if(img.hasAttribute('src')) img.src = '/film/refined/' + chapters[i].id + (phone.matches ? '-phone' : '') + '.webp';
  });
});
function draw() {
  try {
    scene?.seek(time);
  } catch {
    useStills();
  }
  updateCopy();
}
function configure() {
  if (!scene) return;
  try {
    scene.setQuality?.({
      pixelRatio: tier === 0 ? Math.min(1.5, devicePixelRatio) : 0.8,
      detail: tier < 2 ? 1 : 0.5,
    });
    scene.resize(art.clientWidth || 1, art.clientHeight || 1);
    scene.setTheme?.(dark());
    draw();
  } catch {
    useStills();
  }
}
async function build() {
  const ticket = generation;
  building = true;
  const fresh = document.createElement('canvas');
  let replacement: Scene | undefined;
  try {
    const gl = fresh.getContext('webgl2', {alpha:true, antialias:false, failIfMajorPerformanceCaveat: !capture, powerPreference:'low-power'});
    if (!gl) throw Error('WebGL unavailable');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    if (!capture && /swiftshader|llvmpipe|software|softpipe|basic render/i.test(renderer))
      { gl.getExtension('WEBGL_lose_context')?.loseContext(); throw Error('Software renderer'); }
    const api: {
      loadData?: () => Promise<unknown>;
      createScene: (c: HTMLCanvasElement, d: any) => Scene | Promise<Scene>;
    } = await import('../scene/scene');
    const data = await (dataPromise ??= api.loadData?.() ?? Promise.resolve(undefined));
    if (ticket !== generation || !active()) return;
    replacement = await api.createScene(fresh, data);
    if (ticket !== generation || !active()) return;
    scene = replacement;
    replacement = undefined;
    canvas = fresh;
    art.append(fresh);
    fresh.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (canvas === fresh) {
        useStills();
        sync();
      }
    });
    root.dataset.tier = 'scene';
    configure();
  } catch {
    if (ticket === generation) useStills();
  } finally {
    if (replacement) replacement.dispose();
    building = false;
    sync();
  }
}
function animate(now: number) {
  raf = 0;
  if (!active() || !playing()) return;
  const dt = previous ? now - previous : 0;
  time = wrap(time + Math.min(100, dt) / 1000);
  previous = now;
  if (scene && dt > 0 && !capture) {
    samples++;
    sampleTotal += dt;
    if (samples >= 50) {
      if (sampleTotal / samples > 30) {
        tier++;
        if (tier >= 4) useStills();
        else configure();
      }
      samples = 0;
      sampleTotal = 0;
    }
  }
  if (now - lastDraw >= (fallback ? 100 : tier < 3 ? 0 : 32)) {
    draw();
    lastDraw = now;
  }
  raf = requestAnimationFrame(animate);
}
function sync() {
  const action = playing() ? 'Pause' : 'Play';
  button.textContent = action;
  button.setAttribute('aria-label', action + ' film');
  if (!active() || !playing()) {
    cancelAnimationFrame(raf);
    raf = 0;
    previous = 0;
  }
  if (!active()) return;
  if (fallback) {
    if (!stills.childElementCount) useStills();
    root.dataset.tier = 'stills';
  }
  if (!fallback && !scene && !building) {
    void build();
    return;
  }
  if ((scene || fallback) && playing() && !raf) raf = requestAnimationFrame(animate);
  if (parameter !== null && (scene || fallback))
    window.__film = {
      async seek(seconds) {
        if (!Number.isFinite(seconds)) throw Error('Expected finite seconds');
        held = true;
        time = wrap(seconds);
        sync();
        draw();
        if (fallback)
          await Promise.all(
            Array.from(stills.querySelectorAll('img'))
              .filter((img) => Number(img.style.opacity) > 0)
              .map((img) => img.decode()),
          );
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      },
    };
}
function toggle() {
  const play = !playing();
  paused = !play;
  held = false;
  if (play && globalPause) document.querySelector<HTMLButtonElement>('#still-toggle')?.click();
  try {
    if (paused) localStorage.setItem(key, 'paused');
    else localStorage.removeItem(key);
  } catch {}
  sync();
  document.dispatchEvent(new CustomEvent('site:film-pause', { detail: paused }));
}
button.addEventListener('click', toggle);
const transcript = root.querySelector<HTMLDetailsElement>('#film-transcript')!;
root.querySelector('[data-read-film]')!.addEventListener('click', (event) => {
  event.preventDefault();
  transcript.open = true;
  transcript.querySelector('summary')?.focus({ preventScroll: true });
  transcript.scrollIntoView();
});
document.addEventListener('keydown', (e) => {
  if (!visible || e.ctrlKey || e.metaKey || e.altKey) return;
  const pageFocus = e.target === document.body || e.target === document.documentElement;
  if (!pageFocus && (!(e.target instanceof Element) || !root.contains(e.target))) return;
  if (
    e.repeat ||
    e.target instanceof HTMLInputElement ||
    (!pageFocus && e.target !== root && e.key === ' ')
  )
    return;
  if (e.key === ' ' || e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggle();
  }
});
range.addEventListener('input', () => {
  time = Math.min(duration - 0.001, range.valueAsNumber);
  previous = 0;
  draw();
});
for (const mark of root.querySelectorAll<HTMLElement>('.marks span'))
  mark.style.left = (Number(mark.dataset.time) / duration) * 100 + '%';
new ResizeObserver(configure).observe(art);
new MutationObserver(configure).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
scheme.addEventListener('change', configure);
document.addEventListener('site:still', (event) => {
  globalPause = (event as CustomEvent<{pauseFilm: boolean}>).detail.pauseFilm;
  sync();
});
document.addEventListener('visibilitychange', sync);
new IntersectionObserver(
  (entries) => {
    visible = entries.at(-1)!.intersectionRatio > 0;
    clearTimeout(releaseTimer);
    if (!visible) releaseTimer = window.setTimeout(release, 10000);
    sync();
  },
  { threshold: [0, 0.001] },
).observe(art);
window.addEventListener('pagehide', () => {
  left = true;
  release();
  sync();
});
window.addEventListener('pageshow', () => {
  left = false;
  sync();
});
function afterLoad() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const start = () => {
        ready = true;
        sync();
      };
      if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 1200 });
      else setTimeout(start, 40);
    }),
  );
}
if (document.readyState === 'complete') afterLoad();
else window.addEventListener('load', afterLoad, { once: true });
sync();

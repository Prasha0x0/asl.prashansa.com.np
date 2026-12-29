import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import lighthouse from 'lighthouse';
import desktop from 'lighthouse/core/config/desktop-config.js';
import { launch } from 'chrome-launcher';
import { presets, routes, themes, routeName, withBrowser, withPreview } from './preview.mjs';
import config from '../site.config.mjs';

const { values } = parseArgs({
  options: {
    only: { type: 'string' },
    route: { type: 'string', default: '/' },
    preset: { type: 'string', default: 'desktop' },
  },
});
const { route, preset } = values;
assert.ok(routes.includes(route), 'Unknown route');
assert.ok(Object.hasOwn(presets, preset), 'Choose desktop or mobile');
const parts = values.only ? [values.only] : ['axe', 'layout', 'scripts'];
assert.ok(
  parts.every((p) => ['axe', 'layout', 'scripts', 'lighthouse'].includes(p)),
  'Unknown audit',
);
await mkdir('reports', { recursive: true });
const name = routeName(route) + '-' + preset;
async function report(type, value) {
  await writeFile('reports/' + type + '-' + name + '.json', JSON.stringify(value, null, 2) + '\n');
}
async function assertMotion(page, label, pressed, playing) {
  const button = page.getByRole('button', { name: label, exact: true });
  await button.waitFor();
  assert.equal(await button.textContent(), 'Page motion');
  assert.equal(await button.getAttribute('title'), label);
  assert.equal(await button.getAttribute('aria-pressed'), String(pressed));
  assert.equal(await page.locator('html').getAttribute('data-still'), pressed ? '' : null);
  await page.getByRole('button', { name: playing ? 'Pause film' : 'Play film', exact: true }).waitFor();
  await page.locator('#film[data-tier="stills"]').waitFor();
  const input = page.locator('#film-time');
  const start = await input.inputValue();
  if (playing) {
    await page.waitForFunction((value) => document.querySelector('#film-time').value !== value, start);
  } else {
    await page.waitForTimeout(150);
    assert.equal(await input.inputValue(), start);
  }
}

if (parts.includes('lighthouse')) {
  assert.notEqual(route, '/404', 'Choose an indexable route');
  await withPreview(async (origin) => {
    const chrome = await launch({
      chromePath: chromium.executablePath(),
      chromeFlags: ['--headless', '--disable-dev-shm-usage', '--no-sandbox'],
    });
    try {
      const gates = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 95 };
      const { lhr } = await lighthouse(
        origin + route,
        {
          port: chrome.port,
          hostname: '127.0.0.1',
          logLevel: 'error',
          onlyCategories: Object.keys(gates),
          output: 'json',
        },
        preset === 'desktop' ? desktop : undefined,
      );
      await report('lighthouse', lhr);
      assert.ok(!lhr.runtimeError, lhr.runtimeError?.message);
      const scores = Object.fromEntries(
        Object.keys(gates).map((k) => [k, Math.round(100 * lhr.categories[k].score)]),
      );
      console.log(name, scores);
      for (const k of Object.keys(gates)) assert.ok(scores[k] >= gates[k], k + ' below target');
    } finally {
      chrome.kill();
    }
  });
} else
  await withBrowser(
    async (origin, browser) => {
      for (const theme of themes) {
        const ctx = await browser.newContext({ viewport: presets[preset], colorScheme: theme });
        try {
          const page = await ctx.newPage(),
            errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          page.on('console', (m) => {
            if (m.type() === 'error' && !m.text().includes('404 (Not Found)'))
              errors.push(m.text());
          });
          page.on('response', (r) => {
            if (r.status() >= 400 && !(route === '/404' && r.request().isNavigationRequest()))
              errors.push(r.status() + ' ' + r.url());
          });
          await page.addInitScript(() =>
            document.addEventListener('securitypolicyviolation', (e) =>
              console.error(e.violatedDirective + ' ' + e.blockedURI),
            ),
          );
          const response = await page.goto(origin + route);
          if (route !== '/404') assert.equal(response.status(), 200);
          assert.match(response.headers()['content-security-policy'] ?? '', /script-src 'self'/);
          await page.locator('main h1').waitFor();
          await page.evaluate(() => document.fonts.ready);
          if (parts.includes('axe')) {
            const { violations } = await new AxeBuilder({ page })
              .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
              .analyze();
            if (violations.length) await report('axe-' + theme, violations);
            assert.deepEqual(
              violations.map((v) => v.id),
              [],
              name + ' ' + theme,
            );
          }
          if (parts.includes('layout'))
            for (const width of preset === 'desktop' ? [768, 1280] : [320, 375]) {
              await page.setViewportSize({ width, height: presets[preset].height });
              assert.ok(
                await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
                route + ' overflows at ' + width,
              );
            }
          if (parts.includes('scripts')) {
            await page.locator('#theme-toggle').click();
            assert.ok(await page.locator('html').getAttribute('data-theme'));
            if (route === '/') {
              const readFilm = page.getByRole('link', { name: 'Read the film' });
              const control = await readFilm.boundingBox();
              const viewport = page.viewportSize();
              assert.ok(control && control.y >= 0 && control.y + control.height <= viewport.height);
              await readFilm.focus();
              await page.keyboard.press('Enter');
              const transcript = page.locator('#film-transcript[open]');
              assert.equal(await transcript.locator('section').count(), config.film.chapters.length);
              assert.equal(await transcript.locator('summary:focus').count(), 1);

              const on = 'Page motion: on. Pause page motion and film';
              const paused = 'Page motion: paused. Resume page motion and film';
              const reduced = 'Page motion: reduced. Turn page motion on';
              const motion = page.locator('#still-toggle');
              for (const reducedMotion of ['no-preference', 'reduce']) {
                await page.emulateMedia({ reducedMotion });
                await page.goto(origin + '/?film=stills');
                const systemReduces = reducedMotion === 'reduce';
                await assertMotion(page, systemReduces ? reduced : on, systemReduces, true);
                if (systemReduces) {
                  await motion.click();
                  await assertMotion(page, on, false, true);
                }
                await motion.click();
                await assertMotion(page, paused, true, false);
                await page.reload();
                await assertMotion(page, paused, true, false);
                await motion.click();
                await assertMotion(page, on, false, true);
              }
              await page.evaluate((key) => localStorage.removeItem(key), config.slug + '-still');
              await page.reload();
              await assertMotion(page, reduced, true, true);
              await page.getByRole('button', { name: 'Pause film' }).click();
              await assertMotion(page, reduced, true, false);
              const input = page.locator('#film-time');
              await page.reload();
              await assertMotion(page, reduced, true, false);
              await motion.click();
              await assertMotion(page, on, false, false);
              await motion.click();
              await assertMotion(page, 'Page motion: paused. Turn page motion on', true, false);
              await motion.click();
              await page.locator('#film').focus();
              await page.keyboard.press('k');
              await page.waitForFunction(
                () => Number(document.querySelector('#film-time').value) > 0,
              );
              await page.keyboard.press('Space');
              await page.waitForFunction(() => window.__film);
              const chapter = config.film.chapters.at(-1);
              await page.evaluate((t) => window.__film.seek(t), chapter.start);
              assert.match(
                await input.getAttribute('aria-valuetext'),
                new RegExp(chapter.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
              );
              const img = page.locator('.film-stills img').nth(config.film.chapters.length - 1);
              assert.ok(
                await img.evaluate(async (i) => {
                  await i.decode();
                  return i.naturalWidth > 0;
                }),
              );
              await page.goto(origin + '/?film=1');
              await page.waitForFunction(() => window.__film);
              assert.equal(await page.locator('#film').getAttribute('data-tier'), 'scene');
              const pose = page.locator('.film-art .pose-label');
              assert.equal(await pose.textContent(), 'A');
              assert.ok(await pose.isVisible());
              await page.evaluate(() => window.__film.seek(20));
              const manifest = JSON.parse(await readFile('src/scene/assets/film.json', 'utf8'));
              const expectedShare = (100 * Math.max(...manifest.probabilities)).toFixed(2) + '%';
              assert.match(await page.locator('.film-cue:visible').innerText(), /fine-tuning data/);
              const share = page.locator('.answer-share:visible span');
              assert.equal(await share.innerText(), expectedShare);
              await page.evaluate(() => window.__film.seek(11.8));
              const block = page.locator('.film-art .block-label');
              assert.match(await block.textContent(), /Block 1.*16 channels/);
              assert.ok(await block.isVisible());
              assert.equal(await pose.isVisible(), false);
              await page.evaluate(() =>
                document
                  .querySelector('.film-art canvas')
                  .getContext('webgl2')
                  .getExtension('WEBGL_lose_context')
                  .loseContext(),
              );
              await page.waitForFunction(
                () => document.querySelector('#film').dataset.tier === 'stills',
              );
              await page.evaluate(() => window.__film.seek(0));
            }
            const plain = await browser.newContext({ javaScriptEnabled: false });
            try {
              const p = await plain.newPage();
              await p.goto(origin + route);
              assert.ok(await p.locator('main h1').textContent());
              if (route === '/') {
                await p.locator('#film-transcript > summary').click();
                await p.getByText('All 36 class probabilities', {exact:true}).click();
                const manifest = JSON.parse(await readFile('src/scene/assets/film.json', 'utf8'));
                const rows = await p.locator('#film-transcript tbody tr').allTextContents();
                assert.deepEqual(rows.sort(), manifest.classes.map((c,i) =>
                  c.toUpperCase() + manifest.probabilities[i]).sort());
                assert.equal(
                  await p.locator('.transcript section').count(),
                  config.film.chapters.length,
                );
              }
            } finally {
              await plain.close();
            }
          }
          assert.deepEqual(errors, [], name + ' ' + theme);
        } finally {
          await ctx.close();
        }
      }
      console.log('Passed', name, parts.join(', '), 'in both themes');
    },
    ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  );

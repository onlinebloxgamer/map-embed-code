import {createServer} from 'node:http';
import { tool, reveal } from './drawing-ui-helpers.mjs';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, join, extname, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { chromium } from 'playwright';
const dist = resolve('dist'); const workerDir = resolve('.wrangler/drawing-server-test');
let mf, base;
const project = { format: 'map-embed-drawing', version: 1, title: 'Coverage example', features: [
  { type: 'Feature', id: 'public-marker', geometry: { type: 'Point', coordinates: [77, 28] }, properties: { kind: 'marker', name: 'Public marker' } },
  { type: 'Feature', id: 'hidden-marker', geometry: { type: 'Point', coordinates: [78, 29] }, properties: { kind: 'marker', name: 'Hidden note', hidden: true } },
], viewport: { center: [77, 28], zoom: 10, bearing: 0, pitch: 0 } };
const headers = { 'Content-Type': 'application/json', Origin: 'http://localhost', 'CF-Connecting-IP': '192.0.2.10' };
async function call(path, method = 'GET', data, token, extra = {}) {
  return mf.dispatchFetch(`http://localhost${path}`, { method, headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
}
before(async () => {
  mkdirSync(workerDir, { recursive: true });
  const built = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'pages', 'functions', 'build', '--outdir', workerDir], { encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: resolve('.wrangler/drawing-functions-build.log') } });
  assert.equal(built.status, 0, `${built.stdout}\n${built.stderr}`);
  mf = new Miniflare(convertV4MiniflareOptions({ modules: true, scriptPath: join(workerDir, 'index.js'), compatibilityDate: '2025-09-01', cf: {},
    d1Databases: { MAPS_DB: 'drawing-tests' }, bindings: { TURNSTILE_SITE_KEY: 'fixture-site-key', TURNSTILE_SECRET_KEY: 'fixture-secret', TURNSTILE_HOSTNAME: 'localhost', MAP_SESSION_SECRET: 'a'.repeat(64) },
    outboundService: async request => {
      if (new URL(request.url).hostname !== 'challenges.cloudflare.com') return new Response('Unexpected external request', { status: 503 });
      const token = new URLSearchParams(await request.text()).get('response');
      return Response.json({ success: token === 'valid', hostname: 'localhost', action: 'publish-map' });
    },
    serviceBindings: { ASSETS: request => {
      const path = new URL(request.url).pathname; const file = resolve(dist, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
      if (!file.startsWith(dist + sep) || !existsSync(file)) return new Response('Not found', { status: 404 });
      const responseHeaders = { 'Content-Type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream' };
      if (path === '/draw-on-a-map/') responseHeaders['Content-Security-Policy'] = readFileSync('public/_headers', 'utf8').split('/draw-on-a-map/')[1].match(/Content-Security-Policy: (.+)/)[1];
      return new Response(readFileSync(file), { headers: responseHeaders });
    } },
  }));
  base = new URL(await mf.ready);
  const db = await mf.getD1Database('MAPS_DB');
  for (const file of ['migrations/0001_multiple_location_maps.sql', 'migrations/0002_drawing_maps.sql']) await db.exec(readFileSync(file, 'utf8').replace(/--[^\n]*/g, '').replace(/\r?\n/g, ' '));
});
after(async () => { await mf?.dispose(); });
test('protected create, recovery, stable updates, hidden-feature privacy and authorized deletion', async () => {
  assert.equal((await call('/api/drawings', 'POST', { configuration: project, verification: 'invalid' })).status, 403);
  assert.equal((await call('/api/drawings', 'POST', { configuration: project, verification: 'valid' }, undefined, { Origin: 'https://foreign.example' })).status, 403);
  const created = await call('/api/drawings', 'POST', { configuration: project, verification: 'valid' }); assert.equal(created.status, 201);
  const owner = await created.json(); assert.match(owner.id, /^[a-f\d]{32}$/); assert.match(owner.token, /^[a-f\d]{64}$/);
  const path = `/api/drawings/${owner.id}`;
  const publicResponse = await call(path); const published = await publicResponse.json(); assert.equal(published.configuration.features.length, 1); assert.equal(JSON.stringify(published).includes(owner.token), false); assert.match(publicResponse.headers.get('X-Robots-Tag'), /noindex/);
  assert.equal((await call(path, 'PATCH', project)).status, 401);
  assert.equal((await call(path, 'PATCH', project, '0'.repeat(64))).status, 403);
  assert.equal((await call(path, 'POST', undefined, '0'.repeat(64))).status, 403);
  const recovered = await call(path, 'POST', undefined, owner.token); assert.equal((await recovered.json()).configuration.features.length, 2); assert.equal(recovered.headers.get('Cache-Control'), 'no-store');
  const updated = await call(path, 'PATCH', { ...project, title: 'Updated' }, owner.token); assert.deepEqual(await updated.json(), { id: owner.id });
  const row = await (await mf.getD1Database('MAPS_DB')).prepare('SELECT configuration, edit_token_hash FROM drawing_maps WHERE id = ?').bind(owner.id).first(); assert.equal(JSON.parse(row.configuration).title, 'Updated'); assert.notEqual(row.edit_token_hash, owner.token);
  const viewed = await call(`/drawing/${owner.id}`); assert.equal(viewed.status, 200); assert.match(viewed.headers.get('X-Robots-Tag'), /noindex/); assert.equal((await viewed.text()).includes(owner.token), false);
  const embedded = await call(`/drawing-embed/${owner.id}`); assert.equal(embedded.status, 200); assert.match(embedded.headers.get('Content-Security-Policy'), /frame-ancestors \*/);
  assert.equal((await call(path, 'DELETE', undefined, '0'.repeat(64))).status, 403);
  assert.equal((await call(path, 'DELETE', undefined, owner.token)).status, 200);
  assert.equal((await call(path, 'POST', undefined, owner.token)).status, 403);
});
test('server independently rejects oversized, excessive and invalid projects and limits creation', async () => {
  assert.equal((await call('/api/drawings', 'POST', { configuration: { ...project, features: Array.from({ length: 201 }, (_, i) => ({ ...project.features[0], id: `point-${i}` })) }, verification: 'valid' })).status, 422);
  assert.equal((await call('/api/drawings', 'POST', { configuration: { ...project, title: 'x'.repeat(300000) }, verification: 'valid' })).status, 413);
  assert.equal((await call('/api/drawings', 'POST', { configuration: { ...project, version: 99 }, verification: 'valid' })).status, 422);
  for (let i = 0; i < 6; i++) assert.equal((await call('/api/drawings', 'POST', { configuration: project, verification: 'valid' }, undefined, { 'CF-Connecting-IP': '192.0.2.80' })).status, 201);
  assert.equal((await call('/api/drawings', 'POST', { configuration: project, verification: 'valid' }, undefined, { 'CF-Connecting-IP': '192.0.2.80' })).status, 429);
});
test('browser saves, previews, downloads recovery, updates and restores editing access', async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://tiles.openfreemap.org/**', (route) =>
      route.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e9e4' } }],
        },
      }),
    );
    await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: "window.turnstile={render:function(target,options){queueMicrotask(()=>options.callback('valid'));return 'fixture';},remove:function(){}};",
      }),
    );
    await page.route(/googletagmanager|google-analytics/, (route) => route.abort());
    await page.goto(new URL('/draw-on-a-map/', base).href);
    await page.waitForFunction(() => document.querySelector('#drawing-editor').dataset.styleReady === 'true');
    await tool(page, 'marker', { dismiss: false });
    await page.locator('.choose-symbol').click();
    await page.locator('.icon-browser input').fill('hospital');
    await page.locator('[data-icon=hospital]').first().click();
    await page.locator('#draw-panel-close').click();
    await page.locator('#draw-map canvas').click({ position: { x: 390, y: 260 } });
    await tool(page, 'line', { dismiss: false });
    await page.locator('[name=labelTotal]').check();
    await page.locator('#draw-panel-close').click();
    const surface = page.locator('#draw-map .maplibregl-canvas');
    for (const x of [580, 790]) await surface.click({ position: { x, y: 310 } });
    await page.locator('#draw-map .measure-labels').waitFor();
    await tool(page, 'select');
    await surface.click({ position: { x: 690, y: 310 } });
    await page.locator('#object-angle').fill('30');
    await page.locator('#object-angle').press('Enter');
    const rotated = JSON.parse(await page.locator('#draw-properties [name=coordinates]').inputValue());
    assert.notEqual(rotated[0][1], rotated[1][1]);
    await page.locator('#draw-panel-close').click();
    if (await page.locator('#draw-share').isVisible()) await page.locator('#draw-share').click();
    else {
      await page.locator('.draw-map-menu>summary').click();
      await page.locator('[data-proxy=draw-share]').click();
    }
    await page.locator('#draw-save-form [name=title]').fill('Browser drawing');
    await page.getByRole('button', { name: 'Save public map', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('#draw-share-status').textContent.startsWith('Saved.'),
    );
    const url = await page.locator('#draw-public-url').inputValue();
    assert.match(url, /\/drawing\/[a-f\d]{32}$/);
    await page.frameLocator('#draw-embed-preview').locator('.draw-map-label').waitFor();
    const screenshots =
      process.env.DRAWING_PINS === '1' ? 'docs/screenshots/drawing-markers' : '.wrangler/drawing-server-test';
    mkdirSync(screenshots, { recursive: true });
    await page.locator('#draw-embed-preview').scrollIntoViewIfNeeded();
    const publicPage = await browser.newPage({
      viewport: { width: 1100, height: 780 },
      deviceScaleFactor: 1,
    });
    await publicPage.route(/googletagmanager|google-analytics/, (route) => route.abort());
    await publicPage.route('https://tiles.openfreemap.org/**', (route) =>
      route.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e9e4' } }],
        },
      }),
    );
    await publicPage.goto(url);
    const embed = page.frames().find((f) => f.url().includes('/drawing-embed/'));
    for (const view of [publicPage, embed]) {
      const image = view.locator('.draw-map-label[data-presentation=symbol] img');
      await image.waitFor();
      await image.evaluate((img) => img.decode());
      const data = await view.locator('#drawing-data').evaluate((el) => JSON.parse(el.textContent));
      const config = data.configuration ?? data.project ?? data;
      assert.equal(config.features[0].properties.pin.id, 'hospital');
      assert.deepEqual(config.features[1].geometry.coordinates, rotated);
      assert.equal(config.features[1].properties.rotation, 30);
      await view.locator('.measure-labels').waitFor();
    }
    await publicPage.screenshot({ path: screenshots + '/shared.jpg' });
    await publicPage.close();

    await page
      .frameLocator('#draw-embed-preview')
      .getByRole('button', { name: 'Zoom out', exact: true })
      .click({ clickCount: 2, delay: 250 });
    await page.waitForTimeout(600);
    await page.locator('#draw-embed-preview').screenshot({ path: screenshots + '/embed.jpg' });
    const overlay = page.frameLocator('#draw-embed-preview').locator('.measure-labels');
    await overlay.waitFor();
    assert.ok(
      await overlay.evaluate((c) =>
        c
          .getContext('2d')
          .getImageData(0, 0, c.width, c.height)
          .data.some((v) => v > 0),
      ),
    );
    await page.frameLocator('#draw-embed-preview').locator('.draw-map-label').click();
    await page.frameLocator('#draw-embed-preview').locator('.maplibregl-popup-content').waitFor();
    const downloaded = page.waitForEvent('download');
    await page.locator('#draw-recovery-download').click();
    const recovery = JSON.parse(readFileSync(await (await downloaded).path(), 'utf8'));
    assert.equal(recovery.kind, 'drawing-map-recovery');
    await page.locator('#draw-save-form [name=title]').fill('Updated browser drawing');
    await page.getByRole('button', { name: 'Save public map', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('#draw-share-status').textContent.startsWith('Saved.'),
    );
    assert.equal(await page.locator('#draw-public-url').inputValue(), url);
    await page.locator('#draw-share-dialog form[method=dialog] button').click();
    await page.waitForFunction(
      () => document.querySelector('#draw-local-status').textContent === 'Saved in this browser.',
    );
    await page.reload();
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 2);
    if (await page.locator('#draw-share').isVisible()) await page.locator('#draw-share').click();
    else {
      await page.locator('.draw-map-menu>summary').click();
      await page.locator('[data-proxy=draw-share]').click();
    }
    assert.equal(await page.locator('#draw-public-url').inputValue(), url);
    await page.getByText('Restore editing access', { exact: true }).click();
    await page
      .locator('#draw-recovery-file')
      .setInputFiles({
        name: 'recovery.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(recovery)),
      });
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('#draw-recover').click();
    await page.waitForFunction(
      () => document.querySelector('#draw-share-status').textContent === 'Editing access restored.',
    );
    page.once('dialog', (dialog) => dialog.accept());
    await page.locator('#draw-delete-saved').click();
    await page.waitForFunction(() =>
      document.querySelector('#draw-share-status').textContent.startsWith('Published map deleted.'),
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

// The Functions bundle alone bypasses Pages' invocation filter. Check the deployed artifact too.
test('Pages forwards all public drawing and management URLs', () => {
  const { include, exclude } = JSON.parse(readFileSync(join(dist, '_routes.json'), 'utf8'));
  for (const url of ['/api/drawings', '/api/drawings/', '/drawing/', '/drawing-embed/', '/map/', '/embed/']) {
    const path = url.endsWith('/') ? url + 'a'.repeat(32) : url;
    const matches = (rule) => (rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : rule === path);
    assert.ok(include.some(matches) && !exclude.some(matches), path + ' bypasses Pages Functions');
  }
});

test('generated iframe paints tiles, saved geometry and icons on a separate origin', async (t) => {
  const live = process.env.DRAWING_IFRAME_LIVE === '1';
  const dir = live ? 'docs/screenshots/drawing-iframe' : workerDir;
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1366, height: 960 } });
  const errors = [];
  context.on('page', (page) => {
    page.on('pageerror', (e) => errors.push(e.name));
    page.on('console', (m) => {
      if (m.type() === 'error' && m.location().url.includes('drawing-embed'))
        errors.push(m.text().slice(0, 100));
    });
  });
  context.on('response', (r) => {
    if (r.status() >= 400 && /drawing-embed|\/drawing\/|\/_astro\/|drawing-flags/.test(r.url()))
      errors.push([r.status(), new URL(r.url()).pathname]);
  });
  context.on('requestfailed', (r) => {
    if (/\/_astro\/|drawing-flags/.test(r.url()))
      errors.push([new URL(r.url()).pathname, r.failure()?.errorText]);
  });
  const page = await context.newPage();
  const tile = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e3edfa';
    ctx.fillRect(0, 0, 256, 256);
    return c.toDataURL().split(',')[1];
  });
  const cache = new Map();
  let tiles = 0;
  await context.route('https://tiles.openfreemap.org/**', async (route) => {
    const url = route.request().url();
    if (live) {
      if (!cache.has(url)) cache.set(url, route.fetch({ timeout: 60000 }));
      const response = await cache.get(url);
      if (url.endsWith('.pbf') && url.includes('/planet/') && response.ok()) tiles++;
      if (!response.ok()) errors.push(new URL(url).pathname);
      return route.fulfill({ response });
    }
    if (url.endsWith('.png')) {
      tiles++;
      return route.fulfill({ contentType: 'image/png', body: Buffer.from(tile, 'base64') });
    }
    return route.fulfill({
      json: {
        version: 8,
        sources: {
          fixture: {
            type: 'raster',
            tiles: ['https://tiles.openfreemap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
          },
        },
        layers: [{ id: 'fixture', type: 'raster', source: 'fixture' }],
      },
    });
  });
  await context.route(/googletagmanager|google-analytics|fonts\.google/, (r) => r.fulfill({ body: '' }));
  await context.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: "window.turnstile={render:(el,o)=>{queueMicrotask(()=>o.callback('valid'));return 'widget'},remove:()=>{}}",
    }),
  );
  const features = [];
  function add(kind, type, coordinates, props) {
    features.push({
      type: 'Feature',
      id: 'item' + features.length,
      geometry: { type, coordinates },
      properties: { kind, name: kind, ...props },
    });
  }
  const point = (x, y) => [77.21 + x * 0.000086, 28.615 - y * 0.000075];
  const shape = (kind, points, color, extra = {}) =>
    add(kind, 'Polygon', [points.map(([x, y]) => point(x, y))], {
      fill: color,
      stroke: color,
      fillOpacity: 1,
      rotation: 30,
      ...extra,
    });
  shape(
    'polygon',
    [
      [-125, 38],
      [-74, 6],
      [-46, 60],
      [-125, 38],
    ],
    '#d92451',
  );
  shape(
    'rectangle',
    [
      [-30, 24],
      [12, 0],
      [32, 35],
      [-10, 59],
      [-30, 24],
    ],
    '#008542',
  );
  const ring = Array.from({ length: 32 }, (_, n) => [
    85 + 26 * Math.cos((n * Math.PI) / 16),
    32 + 26 * Math.sin((n * Math.PI) / 16),
  ]);
  shape('circle', [...ring, ring[0]], '#7843bd', { center: point(85, 32), radiusMeters: 216, rotation: 0 });
  add('line', 'LineString', [point(-125, -55), point(-30, -20)], {
    stroke: '#0062c7',
    strokeWidth: 7,
    rotation: 20,
    labels: ['Total'],
  });
  add('arrow', 'LineString', [point(30, -20), point(118, -55)], {
    stroke: '#bd5205',
    strokeWidth: 5,
    rotation: -22,
    arrows: 'end',
  });
  for (const [i, type] of ['classic', 'symbol', 'landmark', 'number', 'standalone'].entries()) {
    add('marker', 'Point', point(-110 + i * 55, -68), {
      name: type,
      size: 36,
      pin: { type, id: type === 'landmark' ? 'taj-mahal' : 'hospital' },
    });
  }
  add('marker', 'Point', point(0, -12), { name: 'Legacy', icon: 'circle' });
  add('text', 'Point', point(0, 88), { text: 'Walking tour', rotation: -12 });
  add('marker', 'Point', point(0, 0), { name: 'Excluded', hidden: true });
  const scene = { ...project, features, viewport: { ...project.viewport, center: point(0, 0), zoom: 13 } };
  await page.goto(new URL('/draw-on-a-map/', base).href);
  await page.waitForSelector('[data-style-ready=true]');
  await (await reveal(page, '#draw-import')).click();
  await page
    .locator('#draw-import-file')
    .setInputFiles({
      name: 'tour.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(scene)),
    });
  await page.locator('#draw-import-mode').selectOption('replace');
  page.once('dialog', (d) => d.accept());
  await page.locator('#draw-import-apply').click();
  await page.locator('#draw-import-dialog').waitFor({ state: 'hidden' });
  await page.locator('[data-presentation=landmark] img').first().waitFor();
  await page.evaluate(() =>
    localStorage.setItem(
      'draw-export-v1',
      JSON.stringify({ values: { legend: false, coverage: 'selected', width: '2560' }, order: [] }),
    ),
  );
  if (await page.locator('#draw-share').isVisible()) await page.locator('#draw-share').click();
  else {
    await page.locator('.draw-map-menu>summary').click();
    await page.locator('[data-proxy=draw-share]').click();
  }
  await page.getByRole('button', { name: 'Save public map', exact: true }).click();
  await page.locator('#draw-public-url').waitFor();
  const url = await page.locator('#draw-public-url').inputValue();
  const code = await page.locator('#draw-embed-code').inputValue();
  const src = await page.locator('#draw-embed-preview').getAttribute('src');
  const response = await context.request.get(url.replace('/drawing/', '/api/drawings/'));
  assert.equal(response.status(), 200);
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ['configuration', 'id']);
  assert.equal(data.configuration.features.length, features.length - 1);
  assert.deepEqual(
    data.configuration.viewport.center.map((n) => n.toFixed(4)),
    point(0, 0).map((n) => n.toFixed(4)),
  );
  assert.doesNotMatch(JSON.stringify(data) + code, /Excluded|edit_token|recovery|[a-f0-9]{64}/);

  async function verify(view, name) {
    await view.locator('#drawing-view-status').waitFor({ state: 'hidden', timeout: 90000 });
    const canvas = view.locator('#drawing-view-map .maplibregl-canvas');
    await canvas.waitFor({ timeout: 12000 }).catch(async (error) => {
      console.log(
        name,
        errors,
        await view
          .locator('body')
          .innerText({ timeout: 2000 })
          .catch(() => '-'),
      );
      throw error;
    });
    const box = await canvas.boundingBox();
    assert.ok(box.width > 260 && box.height >= 140);
    await view.locator('.draw-map-label[data-presentation=symbol]').waitFor();
    assert.equal(await view.locator('.draw-map-label img').count(), 5);
    await view
      .locator('.draw-map-label img')
      .evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
    assert.equal(await view.locator('#drawing-view-legend li').count(), 12);
    assert.match(
      await view
        .locator('.maplibregl-ctrl-attrib')
        .innerText()
        .then(async (text) => text || (await view.locator('.maplibregl-ctrl-attrib').textContent())),
      /OpenStreetMap/,
    );
    assert.equal(await view.locator('#drawing-editor,#draw-export-dialog,.transform-overlay').count(), 0);
    const payload = await view.locator('#drawing-data').textContent();
    assert.doesNotMatch(payload, /Excluded|edit_token|recovery|[a-f0-9]{64}/);
    assert.deepEqual(JSON.parse(payload).configuration.features, data.configuration.features);
    const frame = await view.locator('body').screenshot({ path: dir + '/' + name + '.png' });
    const counts = await page.evaluate(async (encoded) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + encoded;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
      const colors = [0xd92451, 0x008542, 0x7843bd, 0x0062c7, 0xbd5205, 0xe3edfa];
      const result = colors.map(() => 0);
      for (let i = 0; i < pixels.length; i += 4) {
        const j = colors.indexOf(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]);
        if (j >= 0) result[j]++;
      }
      return result;
    }, frame.toString('base64'));
    assert.ok(
      counts.slice(0, 5).every((n) => n > 40),
      name + ' ' + counts,
    );
    if (!live) assert.ok(counts[5] > 1000);
  }
  const preview = page.frameLocator('#draw-embed-preview');
  await page.locator('#draw-embed-preview').scrollIntoViewIfNeeded();
  await verify(preview, 'preview');
  await page.locator('#draw-share-dialog form[method=dialog] button').click();
  await page.locator('#draw-workspace').screenshot({ path: dir + '/editor.png' });
  const direct = await context.newPage();
  for (const [link, name] of [
    [url, 'public'],
    [src, 'direct'],
  ]) {
    const result = await direct.goto(link);
    assert.equal(result.status(), 200);
    assert.match(result.headers()['x-robots-tag'], /noindex/);
    assert.match(
      result.headers()['content-security-policy'],
      name === 'public' ? /frame-ancestors 'self'/ : /frame-ancestors \*/,
    );
    assert.equal(result.headers()['x-frame-options'], undefined);
    await verify(direct, name);
  }
  const external = await context.newPage();
  const host = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><meta name="viewport" content="width=device-width"><h1>Visitor map</h1>' + code);
  });
  await new Promise((resolve) => host.listen(0, '127.0.0.1', resolve));
  t.after(() => host.close());
  const address = host.address();
  assert.ok(address && typeof address !== 'string');
  await external.goto('http://127.0.0.1:' + address.port + '/host');
  assert.notEqual(new URL(src).origin, new URL(external.url()).origin);
  const embedded = external.frameLocator('iframe');
  await verify(embedded, 'external');
  await external.screenshot({ path: dir + '/host.png' });
  await external.setViewportSize({ width: 390, height: 844 });
  await embedded.locator('canvas.maplibregl-canvas').evaluate(
    (c) =>
      new Promise((resolve) => {
        const observer = new ResizeObserver(() => {
          if (c.clientWidth > 0 && c.clientWidth <= 390) {
            observer.disconnect();
            resolve(true);
          }
        });
        observer.observe(c);
      }),
    undefined,
    { timeout: 10000 },
  );
  await verify(embedded, 'mobile');
  await embedded.locator('[data-presentation=symbol]').click();
  await embedded.locator('.maplibregl-popup-content').waitFor();
  await direct.goto(src.replace('legend=1', 'legend=0'));
  await direct.locator('.draw-map-label').first().waitFor();
  assert.equal(await direct.locator('#drawing-view-legend').isVisible(), false);
  assert.ok(tiles > 0);
  assert.deepEqual(errors, []);
});


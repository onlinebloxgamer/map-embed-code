import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { drawingBrowser, reveal, tool } from './drawing-ui-helpers.mjs';
import { build } from 'esbuild';

const fixture = {
  format: 'map-embed-drawing',
  version: 1,
  title: 'New Delhi walking tour',
  description: 'A short walk around the centre',
  viewport: { center: [77.21, 28.615], zoom: 13, bearing: 0, pitch: 0 },
  features: [],
};
function add(kind, type, coordinates, props = {}) {
  fixture.features.push({
    type: 'Feature',
    id: 'f' + fixture.features.length,
    geometry: { type, coordinates },
    properties: { kind, name: kind[0].toUpperCase() + kind.slice(1), ...props },
  });
}
for (let i = 0; i < 3; i++)
  add(
    'line',
    'LineString',
    [
      [77.185 + i * 0.006, 28.62],
      [77.191 + i * 0.006, 28.614],
    ],
    { strokeWidth: 6, labels: ['Total'] },
  );
add(
  'line',
  'LineString',
  [
    [77.203, 28.614],
    [77.216, 28.622],
  ],
  {
    stroke: '#cf3826',
    strokeWidth: 5,
    strokeStyle: 'dashed',
    name: 'Garden walk',
    description: 'Meet at the entrance',
  },
);
add(
  'rectangle',
  'Polygon',
  [
    [
      [77.218, 28.609],
      [77.226, 28.613],
      [77.229, 28.608],
      [77.221, 28.604],
      [77.218, 28.609],
    ],
  ],
  { rotation: 30, fill: '#0b8346', fillOpacity: 0.65, stroke: '#0b8346', name: 'Meeting area' },
);
add('marker', 'Point', [77.216, 28.622], {
  size: 56,
  stroke: '#c42a57',
  pin: { type: 'symbol', id: 'hospital', caption: 'Clinic' },
});
add('marker', 'Point', [77.23, 28.62], {
  size: 64,
  pin: { type: 'landmark', id: 'taj-mahal' },
  name: 'Landmark',
});
add('text', 'Point', [77.201, 28.607], { text: 'Start here', rotation: -22, fontSize: 25 });
add('marker', 'Point', [77.21, 28.615], { hidden: true, name: 'Private' });

test('grouping respects symbols, names, descriptions, visibility and explicit order', async () => {
  const result = await build({
    entryPoints: ['src/lib/drawing/export-content.ts'],
    bundle: true,
    write: false,
    format: 'esm',
  });
  const { legendRows } = await import(
    'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
  );
  const a = structuredClone(fixture.features);
  for (const f of a) f.properties.legend = true;
  const rows = () => legendRows(a, { mode: 'group', Counts: 'on' }, []);
  const many = Array.from({ length: 200 }, (_, i) => ({ ...a[0], id: String(i) }));
  assert.equal(legendRows(many, { mode: 'group', Counts: 'on' }, [])[0].text, 'Lines (200)');
  assert.equal(rows()[0].text, 'Lines (3)');
  assert.equal(rows().length, 6);
  a[1].properties.stroke = '#fff000';
  a[2].properties.description = 'One';
  assert.equal(rows().length, 8);
  a[2].properties.description = '';
  a[2].properties.name = 'Other';
  assert.equal(rows().length, 8);
  assert.deepEqual(
    legendRows(a, { mode: 'custom', keyf0: 'on', keyf2: 'on', labelf2: 'New', labelf0: 'First' }, [
      'f2',
      'f0',
    ]).map((r) => r.text),
    ['New', 'First'],
  );
});

test('confirmed map compositions render into real image and PDF files', async (t) => {
  const live = process.env.DRAWING_EXPORT_LIVE === '1';
  const dir = live ? 'docs/screenshots/drawing-exports' : '.wrangler/drawing-exports';
  mkdirSync(dir, { recursive: true });
  const env = await drawingBrowser({ live }),
    p = env.page;
  t.after(env.close);
  if (live) {
    // Playwright routing disables Chromium's HTTP cache. Share successful tile responses within this run.
    const cache = new Map();
    await p.route('https://tiles.openfreemap.org/**', async route => {
      const url = route.request().url();
      if (!cache.has(url)) cache.set(url, route.fetch({timeout:45000,maxRetries:1}));
      try {
        const response = await cache.get(url);
        if (!response.ok()) cache.delete(url);
        await route.fulfill({response});
      } catch (error) {
        cache.delete(url);
        console.log(url, String(error).slice(0,150));
        await route.abort();
      }
    });
  }
  p.on('pageerror', (e) => console.error(e.message));
  const $ = (s) => p.locator(s),
    field = (n) => $('#draw-export-form [name="' + n + '"]');
  await p.goto(env.url);
  await p.waitForSelector('[data-style-ready=true]');
  await (await reveal(p, '#draw-import')).click();
  await $('#draw-import-file').setInputFiles({
    name: 'tour.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await $('#draw-import-mode').selectOption('replace');
  p.once('dialog', (d) => d.accept());
  await $('#draw-import-apply')
    .click({ timeout: 6000 })
    .catch(async (e) => {
      console.log(await $('#draw-import-preview').innerText());
      throw e;
    });
  await $('#draw-import-dialog').waitFor({ state: 'hidden' });
  if (live) p.on('requestfailed', (r) => console.log(r.url(), r.failure()));
  const open = async () => {
    await $('.draw-download>summary').click();
    await $('[data-export-format=png]').click();
  };
  await open();
  const save = async (name, format = 'png') => {
    await field('format').selectOption(format);
    const event = p.waitForEvent('download', { timeout: 90000 });
    await $('#draw-export-form [type=submit]').click();
    const file = await event.catch(async (e) => {
      console.log(await $('#draw-export-status').innerText());
      throw e;
    });
    await file.saveAs(dir + '/' + name + '.' + format);
    const data = readFileSync(await file.path());
    if (format === 'pdf') {
      assert.match(data.toString('latin1'), /\/Subtype \/Image/);
      return;
    }
    return p.evaluate(
      async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
        let pink = 0,
          green = 0,
          credits = 0,
          blue = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
          if (r > 145 && g < 80 && b > 50 && b < 125) pink++;
          if (g > r + 42 && g > b + 20) green++;
          if (b > r + 70) blue++;
          if (i > pixels.length - c.width * 80 && r < 90 && g < 90 && b < 90) credits++;
        }
        return { w: c.width, h: c.height, pink, green, credits, blue };
      },
      'data:image/' + format + ';base64,' + data.toString('base64'),
    );
  };
  await $('#export-paper canvas')
    .waitFor({ timeout: 75000 })
    .catch(async (e) => {
      console.log(await $('#export-preview').innerText());
      throw e;
    });
  if (live) await $('#draw-export-dialog').screenshot({ path: dir + '/dialog.png' });
  const clean = await save('clean');
  console.log(clean);
  assert.equal(clean.w, 800);
  assert.ok(clean.pink > 50 && clean.green > 50 && clean.credits > 40 && clean.blue > 100);
  const check = async (n) => field(n).evaluate((el) => { if(el instanceof HTMLInputElement) el.click(); });
  await check('heading');
  assert.ok((await save('title')).h > clean.h);
  await check('heading');
  await check('legend');
  const grouped = await save('grouped');
  assert.ok(grouped.h > clean.h);
  await field('position').evaluate((el) => {
    el.value = 'Top left';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal((await save('overlay')).h, clean.h);
  await $('#export-key summary').click();
  await field('position').selectOption('Below');
  await field('mode').selectOption('individual');
  await field('columns').selectOption('3');
  assert.ok((await save('columns')).h > clean.h);
  await field('mode').selectOption('custom');
  await check('keyf0');
  await field('labelf1').fill('Walking path');
  await save('custom');
  await check('legend');
  await check('line');
  await check('rectArea');
  assert.equal((await save('measurements')).h, clean.h);
  await check('notes');
  await field('placement').selectOption('section');
  assert.ok((await save('details')).h > clean.h);
  await $('#export-reset').click();
  await field('coverage').selectOption('all');
  await field('orientation').selectOption('portrait');
  const portrait = await save('portrait');
  assert.ok(portrait.h > portrait.w);
  await field('orientation').selectOption('landscape');
  const jpg = await save('landscape', 'jpg');
  assert.ok(jpg.w > jpg.h && jpg.pink > 20);
  await save('print', 'pdf');
  await $('#draw-export-dialog form[method=dialog] button').click();
  await open();
  await $('#export-reuse').click();
  assert.equal(await field('coverage').inputValue(), 'all');
  await $('#draw-export-dialog form[method=dialog] button').click();
  await tool(p, 'select');
  await $('.draw-map-label[data-presentation=symbol]').click();
  await open();
  await field('coverage').selectOption('selected', { timeout: 6000 });
  await check('base');
  const single = await save('selected');
  assert.ok(single.pink > 50 && single.green === 0 && single.blue === 0);
  await field('format').selectOption('json');
  const backup = p.waitForEvent('download');
  await $('#draw-export-form [type=submit]').click();
  const after = JSON.parse(readFileSync(await (await backup).path(), 'utf8'));
  assert.deepEqual(
    after.features.map((f) => f.geometry),
    fixture.features.map((f) => f.geometry),
  );
  assert.equal(after.features[1].properties.name, 'Line');
  await field('format').selectOption('png');
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(await $('#draw-export-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await $('#draw-export-dialog form[method=dialog] button').click();
});

import { tool, tool as selectTool, reveal } from './drawing-ui-helpers.mjs';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

test('drawing gestures, properties, history, locks, style switching and responsive layouts', async () => {
  const dist = resolve('dist');
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(dist, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(dist + sep) || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' })[extname(file)] || 'application/octet-stream');
    res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    page.setDefaultTimeout(15000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.drawingMetrics = { cls: 0, lcp: 0, longestTask: 0, events: [] };
      for (const type of ['layout-shift', 'largest-contentful-paint', 'longtask', 'event']) {
        try { new PerformanceObserver(list => { for (const e of list.getEntries()) {
          if (type === 'layout-shift' && !e.hadRecentInput) window.drawingMetrics.cls += e.value;
          if (type === 'largest-contentful-paint') window.drawingMetrics.lcp = e.startTime;
          if (type === 'longtask') window.drawingMetrics.longestTask = Math.max(window.drawingMetrics.longestTask, e.duration);
          if (type === 'event' && e.interactionId) window.drawingMetrics.events.push(e.duration);
        } }).observe({ type, buffered: true, durationThreshold: 16 }); } catch {}
      }
    });
    await page.route('https://tiles.openfreemap.org/**', route => route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e9e4' } }] } }));
    await page.route(/googletagmanager|google-analytics/, route => route.abort());
    await page.addInitScript(() => localStorage.setItem('draw.v1.keep','false'));
    await page.goto(`http://127.0.0.1:${server.address().port}/draw-on-a-map/`);
    await page.waitForFunction(() => document.querySelector('#drawing-editor')?.dataset.styleReady === 'true', undefined, { timeout: 20000 });
    const canvas = page.locator('#draw-map canvas');
    await tool(page, 'marker'); await canvas.click({ position: { x: 180, y: 180 } });
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 1);
    await (await reveal(page, '#draw-properties [name=name]')).fill('Test location'); await (await reveal(page, '#draw-properties [name=stroke]')).fill('#ff0000');
    await page.getByRole('button', { name: 'Apply properties', exact: true }).click();
    assert.equal(await page.locator('.draw-layer button').first().getAttribute('aria-label'), 'Test location');
    await tool(page, 'polygon');
    await canvas.click({ position: { x: 250, y: 230 } }); await canvas.click({ position: { x: 400, y: 230 } }); await canvas.click({ position: { x: 400, y: 360 } }); await canvas.click({ position: { x: 250, y: 230 } });
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 2);
    const beforeVertex = await page.locator('#draw-properties [name=coordinates]').inputValue();
    await page.locator('#draw-panel-close').click();
    await page.locator('#edit-shape').click();
    const polygonBox = await canvas.boundingBox();
    await page.mouse.move(polygonBox.x + 250, polygonBox.y + 230); await page.mouse.down();
    await page.mouse.move(polygonBox.x + 220, polygonBox.y + 205, { steps: 10 }); await page.mouse.up();
    await page.waitForFunction(before => document.querySelector('#draw-properties [name=coordinates]').value !== before, beforeVertex);
    await page.locator('#draw-undo').click();
    await page.locator('#draw-layers-toggle').click(); await page.getByRole('button', { name: 'Polygon', exact: true }).last().click();
    assert.equal(await page.locator('#draw-properties [name=coordinates]').inputValue(), beforeVertex);
    await page.locator('#draw-undo').click(); assert.equal(await page.locator('.draw-layer').count(), 1);
    await page.locator('#draw-redo').click(); assert.equal(await page.locator('.draw-layer').count(), 2);
    await page.locator('#draw-layers-toggle').click(); await page.getByRole('switch', { name: 'Lock Test location', exact: true }).click();
    await page.getByRole('button', { name: 'Test location', exact: true }).click();
    await (await reveal(page, '#draw-delete')).click(); assert.equal(await page.locator('.draw-layer').count(), 2);
    await (await reveal(page, '#draw-style')).selectOption('dark'); await page.locator('.draw-style-menu>summary').click();
    await page.waitForFunction(() => document.querySelector('#drawing-editor').dataset.styleReady === 'true');
    await page.waitForFunction(() => document.querySelectorAll('.draw-map-label').length === 1); assert.equal(await page.locator('.draw-layer').count(), 2);
    for (const tool of ['line', 'arrow', 'rectangle', 'circle', 'freehand', 'highlighter', 'text']) {
      console.log(`Drawing ${tool}`);
      if (tool === 'circle') {
        await page.getByRole('button', { name: 'Zoom in', exact: true }).click({ clickCount: 3, delay: 150 });
        await page.waitForTimeout(1000);
      }
      const before = await page.locator('.draw-layer').count();
      await selectTool(page, tool);
      await canvas.click({ position: { x: 210, y: 150 } });
      if (tool !== 'text') {
        const box = await canvas.boundingBox();
        await page.mouse.move(box.x + 350, box.y + 280, { steps: 15 });
        await canvas.click({ position: { x: 350, y: 280 } });
      }
      await page.waitForFunction(count => document.querySelectorAll('.draw-layer').length === count + 1, before).catch(async error => {
        console.log({ tool, before, after: await page.locator('.draw-layer').count(), status: await page.locator('#draw-status').textContent(), errors }); throw error;
      });
    }
    await page.locator('#draw-properties [name=text]').fill('Meeting point');
    await page.locator('#draw-properties [name=fontSize]').fill('24');
    await page.getByRole('button', { name: 'Apply properties', exact: true }).click();
    assert.equal(await page.locator('.draw-map-label').filter({ hasText: 'Meeting point' }).count(), 1);
    await page.locator('#draw-layers-toggle').click(); await page.locator('#draw-filter').fill('Test location'); assert.equal(await page.locator('.draw-layer').count(), 1);
    await page.locator('#draw-filter').fill(''); assert.equal(await page.locator('.draw-layer').count(), 9);
    const nameInput = await reveal(page, '#draw-properties [name=name]'); const featureName = await nameInput.inputValue();
    await nameInput.focus(); await page.keyboard.press('Delete'); assert.equal(await page.locator('.draw-layer').count(), 9);
    await nameInput.fill(featureName);
    await (await reveal(page, '#draw-duplicate')).click(); assert.equal(await page.locator('.draw-layer').count(), 10);
    await page.locator('#draw-undo').click(); assert.equal(await page.locator('.draw-layer').count(), 9);
    await tool(page, 'polygon'); await page.locator('[data-tool=pan]').focus(); await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-tool=pan]').getAttribute('aria-pressed'), 'true');
    await page.locator('#draw-query').fill('28.6139, 77.2090'); await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('#draw-status').textContent === 'Moved to coordinates.');
    await page.locator('[data-panel=draw-settings-panel]').last().click(); await page.getByText('Exact radius & concentric circles', { exact: true }).click();
    await page.getByRole('button', { name: 'Add radius circles', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 12);
    assert.equal(await page.locator('#draw-legend li').count(), 12);
    await page.locator('#draw-layers-toggle').click(); await page.getByRole('button', { name: '5 kilometers radius', exact: true }).click();
    await page.locator('#draw-properties [name=radiusUnit]').selectOption('miles');
    await page.locator('#draw-properties [name=radiusMeters]').fill('4');
    await page.getByRole('button', { name: 'Apply properties', exact: true }).click();
    assert.equal(Number(await page.locator('#draw-properties [name=radiusMeters]').inputValue()), 6437.376, await page.evaluate(() => JSON.stringify({ status: document.querySelector('#draw-status').textContent, invalid: [...document.querySelectorAll('#draw-properties :invalid')].map(el => ({ name: el.name, message: el.validationMessage })) })));
    await page.locator('[data-panel=draw-settings-panel]').last().click(); await page.getByText('Service area checker', { exact: true }).click();
    await page.locator('#draw-checker-settings [name=enabled]').check();
    await page.getByRole('button', { name: 'Apply checker settings', exact: true }).click();
    assert.match(await page.locator('#draw-checker-result').textContent(), /Multiple matching.*5 kilometers radius/);
    await page.locator('#draw-checker-form [name=lat]').fill('-50');
    await page.getByRole('button', { name: 'Check coordinates', exact: true }).click();
    assert.equal(await page.locator('#draw-checker-result').textContent(), 'Outside service area');
    await page.getByText('Optional starter templates', { exact: true }).click();
    await page.locator('#draw-template-form [name=template]').selectOption('Farm fields');
    await page.getByRole('button', { name: 'Add example features', exact: true }).click();
    assert.equal(await page.locator('.draw-layer').count(), 15);
    await page.locator('#draw-import').click();
    await page.locator('#draw-import-file').setInputFiles({ name: 'example.geojson', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Imported point' }, geometry: { type: 'Point', coordinates: [77.2, 28.6] } }] })) });
    await page.getByRole('button', { name: 'Apply import', exact: true }).click(); await page.locator('#draw-import-dialog').waitFor({state:'hidden'});
    assert.equal(await page.locator('.draw-layer').count(), 16);
    for (const [name, content] of [
      ['point.csv', 'title,latitude,longitude\nCSV place,28.61,77.21'],
      ['point.kml', '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><name>KML place</name><Point><coordinates>77.22,28.62,0</coordinates></Point></Placemark></kml>'],
      ['point.gpx', '<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><wpt lat="28.63" lon="77.23"><name>GPX place</name></wpt></gpx>'],
    ]) {
      await page.locator('#draw-import').click(); await page.locator('#draw-import-file').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
      await page.getByRole('button', { name: 'Apply import', exact: true }).click(); await page.locator('#draw-import-dialog').waitFor({state:'hidden'});
    }
    assert.equal(await page.locator('.draw-layer').count(), 19);
    page.once('dialog', dialog => dialog.accept()); await (await reveal(page, '#draw-new')).click();
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 0);
    page.once('dialog', dialog => dialog.accept()); await (await reveal(page, '#draw-restore-draft')).click();
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 19);
    await (await reveal(page, '#draw-export')).click();
    for (const format of ['geojson', 'json', 'kml', 'gpx', 'png', 'jpg', 'pdf']) {
      await page.locator('#draw-export-form [name=format]').selectOption(format);
      if (format === 'kml' || format === 'gpx') page.once('dialog', dialog => dialog.accept());
      const downloaded = page.waitForEvent('download', { timeout: 45000 });
      await page.locator('#draw-export-form button[type=submit]').click();
      const download = await downloaded; const bytes = readFileSync(await download.path());
      if (format === 'geojson') assert.equal(JSON.parse(bytes).features.length, 19);
      if (format === 'json') assert.equal(JSON.parse(bytes).format, 'map-embed-drawing');
      if (format === 'png') { assert.equal(bytes.readUInt32BE(16), 800); assert.ok(bytes.length > 10000); await download.saveAs('.wrangler/drawing/export.png'); }
      if (format === 'pdf') { assert.equal(bytes.subarray(0, 4).toString(), '%PDF'); assert.ok(bytes.length > 10000); }
      if (format === 'jpg') assert.equal(bytes.readUInt16BE(0), 0xffd8);
      if (format === 'kml' || format === 'gpx') assert.equal(await page.evaluate(xml => new DOMParser().parseFromString(xml, 'application/xml').querySelectorAll('parsererror').length, bytes.toString()), 0);
    }
    await page.locator('#draw-export-dialog form[method=dialog] button').click();
    mkdirSync('.wrangler/drawing', { recursive: true });
    writeFileSync('.wrangler/drawing/lab-metrics.json', JSON.stringify(await page.evaluate(() => ({ ...window.drawingMetrics, navigation: performance.getEntriesByType('navigation')[0].toJSON(), environment: 'Desktop Chrome, local static server, fixture basemap, no throttling; not field Core Web Vitals' })), null, 2));
    for (const width of [360, 390, 768, 1024, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(100);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}`);
      await page.screenshot({ path: `.wrangler/drawing/editor-${width}.png`, fullPage: true });
    }
    assert.deepEqual(errors, []);
    const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await touch.route('https://tiles.openfreemap.org/**', route => route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e4e9e4' } }] } }));
    await touch.route(/googletagmanager|google-analytics/, route => route.abort());
    await touch.addInitScript(() => localStorage.setItem('draw.v1.keep','false'));
    await touch.goto(`http://127.0.0.1:${server.address().port}/draw-on-a-map/`);
    await touch.waitForFunction(() => document.querySelector('#drawing-editor').dataset.styleReady === 'true');
    assert.equal(await touch.locator('#draw-panel').isVisible(), false);
    await tool(touch, 'marker'); await touch.locator('#draw-map canvas').tap({ position: { x: 150, y: 150 } });
    await touch.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 1);
    assert.equal(await touch.locator('#draw-panel').isVisible(), true);
    
    await (await reveal(touch, '#draw-properties [name=name]')).fill('Touch marker'); await touch.getByRole('button', { name: 'Apply properties', exact: true }).tap();
    await touch.locator('#draw-panel-close').tap(); assert.equal(await touch.locator('#draw-panel').isVisible(), false);
    await touch.locator('#draw-map').scrollIntoViewIfNeeded(); await touch.screenshot({ path: '.wrangler/drawing/mobile-touch.png' });
    assert.ok(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await touch.close();
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});

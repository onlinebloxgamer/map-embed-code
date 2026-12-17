import { tool, reveal } from './drawing-ui-helpers.mjs';
// Opt-in network check. Uses public tiles; never publishes maps or contacts production APIs.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname, sep } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

test('live OpenFreeMap basemap exports with visible drawings', { skip: process.env.DRAWING_LIVE !== '1' }, async () => {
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
  const failures = []; const responses = []; const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } }); page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      window.liveMetrics = { lcp: 0, cls: 0, longestTask: 0, maxEventDuration: 0, shifts: [] };
      let firstShift = 0, lastShift = 0, windowScore = 0;
      for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask', 'event']) {
        try { new PerformanceObserver(list => { for (const e of list.getEntries()) {
          if (type === 'largest-contentful-paint') window.liveMetrics.lcp = e.startTime;
          if (type === 'longtask') window.liveMetrics.longestTask = Math.max(window.liveMetrics.longestTask, e.duration);
          if (type === 'event' && e.interactionId) window.liveMetrics.maxEventDuration = Math.max(window.liveMetrics.maxEventDuration, e.duration);
          if (type === 'layout-shift' && !e.hadRecentInput) {
            window.liveMetrics.shifts.push({ time: e.startTime, value: e.value, sources: e.sources.map(s => ({ node: s.node?.id || s.node?.className || s.node?.nodeName, previous: s.previousRect.toJSON(), current: s.currentRect.toJSON() })) });
            if (!firstShift || e.startTime - lastShift > 1000 || e.startTime - firstShift > 5000) { firstShift = e.startTime; windowScore = 0; }
            lastShift = e.startTime; windowScore += e.value; window.liveMetrics.cls = Math.max(window.liveMetrics.cls, windowScore);
          }
        } }).observe({ type, buffered: true, durationThreshold: 16 }); } catch {}
      }
    });
    await page.route(/googletagmanager|google-analytics/, route => route.abort());
    page.on('pageerror', error => errors.push(error.message));
    page.on('requestfailed', request => { if (request.url().includes('openfreemap')) failures.push({ url: request.url(), error: request.failure() }); });
    page.on('response', response => { if (response.url().includes('openfreemap')) responses.push({ url: response.url(), status: response.status() }); });
    await page.goto(`http://127.0.0.1:${server.address().port}/draw-on-a-map/`);
    await page.waitForFunction(() => document.querySelector('#drawing-editor').dataset.styleReady === 'true');
    await page.waitForTimeout(1500);
    const navigationMetrics = await page.evaluate(() => ({ ...window.liveMetrics }));
    await page.locator('#draw-query').fill('28.6139, 77.2090'); await page.getByRole('button', { name: 'Search', exact: true }).click();
    await tool(page, 'marker'); await page.locator('#draw-map canvas').click({ position: { x: 300, y: 250 } });
    await page.waitForFunction(() => document.querySelectorAll('.draw-layer').length === 1);
    const interactionMetrics = await page.evaluate(() => ({ ...window.liveMetrics }));
    mkdirSync('.wrangler/drawing', { recursive: true });
    writeFileSync('.wrangler/drawing/live-metrics.json', JSON.stringify({ navigationMetrics, interactionMetrics, environment: 'Chrome, local static assets, live OpenFreeMap, software WebGL, no throttling. One navigation and marker interaction; not field INP/CWV.' }, null, 2));
    await tool(page, 'line', { dismiss: false });
    await page.locator('[name=labelTotal]').check();
    await page.locator('#draw-panel-close').click();
    const surface = page.locator('#draw-map .maplibregl-canvas');
    for (const x of [580, 790]) await surface.click({ position: { x, y: 310 } });
    await page.locator('#draw-map .measure-labels').waitFor();
    await (await reveal(page, '#draw-export')).click(); await page.locator('#draw-export-form [name=format]').selectOption('png');
    const downloaded = page.waitForEvent('download', { timeout: 90000 }).catch(async error => { console.log({ exportStatus: await page.locator('#draw-export-status').textContent() }); throw error; }); await page.locator('#draw-export-form button[type=submit]').click();
    const output = await downloaded; mkdirSync('.wrangler/drawing', { recursive: true }); await output.saveAs('.wrangler/drawing/live-export.png');
    const bytes = readFileSync(await output.path()); assert.equal(bytes.readUInt32BE(16), 800); assert.ok(bytes.length > 30000);
    assert.ok(responses.some(response => response.url.includes('.pbf') && response.status === 200));
    assert.deepEqual(errors, []);
    await page.locator('#draw-export-dialog form[method=dialog] button').click(); await page.locator('#draw-map').scrollIntoViewIfNeeded();
    await page.screenshot({ path: '.wrangler/drawing/live-editor.png' });
  } finally {
    mkdirSync('.wrangler/drawing', { recursive: true }); writeFileSync('.wrangler/drawing/live-network.json', JSON.stringify({ failures, responses, errors }, null, 2));
    await browser.close(); await new Promise(r => server.close(r));
  }
});

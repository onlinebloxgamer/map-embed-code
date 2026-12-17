import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { after, before, test } from 'node:test';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { chromium } from 'playwright';

const dist = resolve('dist');
const workerDir = resolve('.wrangler/maps-test');
const migration = readFileSync('migrations/0001_multiple_location_maps.sql', 'utf8');
const toolHeaders = readFileSync('public/_headers', 'utf8').match(/^\s*Content-Security-Policy: (.+)$/m)[1];
const marker = { title: 'Museum', lat: 40.67, lng: -73.96, description: '<img src=x onerror=alert(1)>', website: 'https://example.org/' };
const draft = { title: 'Test map', markers: [marker], settings: {} };
const tool = '/multiple-location-map-generator/';
const guide = '/guides/how-to-create-map-with-multiple-pins/';
const guidePages = [
  guide,
  '/guides/embed-google-map-multiple-locations/',
  '/guides/embed-google-maps-wordpress/',
  '/guides/embed-google-maps-shopify/',
];
const localePrefixes = { en: '', es: '/es', de: '/de' };
const parseStructuredData = (html) => Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), ([, json]) => JSON.parse(json));
const styleHost = 'https://tiles.openfreemap.org';
const fixtureStyle = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e3ede6' } }] };
const styleRequests = [];
let photonRequests = 0;
const outboundRequests = [];
let mf;
let base;
let browser;
let created;

function assets(request) {
  const pathname = new URL(request.url).pathname;
  const filename = resolve(dist, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
  if (!filename.startsWith(`${dist}${sep}`) || !existsSync(filename)) return new Response('Asset unavailable', { status: 404 });
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.xml': 'application/xml', '.webp': 'image/webp' };
  const headers = { 'Content-Type': types[extname(filename)] ?? 'application/octet-stream' };
  if (Object.values(localePrefixes).some((prefix) => pathname === prefix + tool)) headers['Content-Security-Policy'] = toolHeaders;
  return new Response(readFileSync(filename), { headers });
}

async function provider(request) {
  const url = new URL(request.url);
  outboundRequests.push(`${url.hostname}${url.pathname}`);
  if (url.hostname === 'challenges.cloudflare.com' && url.pathname === '/turnstile/v0/siteverify') {
    const token = new URLSearchParams(await request.text()).get('response');
    return Response.json({ success: ['publish-map', 'geocode'].includes(token), hostname: 'localhost', action: token });
  }
  if (url.hostname === 'photon.example.org' && url.pathname === '/api') {
    photonRequests++;
    assert.equal(url.searchParams.get('limit'), '5');
    const query = url.searchParams.get('q');
    if (query.startsWith('Busy')) return new Response(null, { status: 429 });
    if (query.startsWith('Broken')) return new Response(null, { status: 503 });
    if (query.startsWith('Redirect')) return new Response(null, { status: 302, headers: { Location: 'https://elsewhere.example.org/api' } });
    const features = query.startsWith('Unknown') ? [] : [{
      type: 'Feature', geometry: { type: 'Point', coordinates: [-73.9636, 40.6712] },
      properties: { name: 'Brooklyn Museum', street: 'Eastern Parkway', housenumber: '200', city: 'Brooklyn', state: 'NY' },
    }];
    return Response.json({ type: 'FeatureCollection', features });
  }
  return new Response('Unexpected outgoing request', { status: 502 });
}

function workerOptions(overrides = {}) {
  return convertV4MiniflareOptions({
    // An empty object models missing edge metadata; cf: false uses Miniflare's Austin fixture.
    modules: true, scriptPath: join(workerDir, 'index.js'), compatibilityDate: '2025-09-01', outboundService: provider, cf: {},
    serviceBindings: { ASSETS: assets }, d1Databases: { MAPS_DB: 'maps-test' },
    bindings: {
      PHOTON_BASE_URL: 'https://photon.example.org', PHOTON_ALLOW_AUTOCOMPLETE: 'true', PHOTON_ALLOW_BULK: 'true', PHOTON_REQUESTS_PER_SECOND: '10',
      TURNSTILE_SITE_KEY: 'fixture-site-key', TURNSTILE_SECRET_KEY: 'fixture-secret', TURNSTILE_HOSTNAME: 'localhost',
      MAP_SESSION_SECRET: 'a'.repeat(64), ...overrides,
    },
  });
}

async function mockTiles(page) {
  await page.route(`${styleHost}/styles/*`, (route) => {
    styleRequests.push(route.request().url());
    return route.fulfill({ json: fixtureStyle, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
}

async function browserForMaps() {
  if (!browser) {
    const installedChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    const chrome = process.env.MAP_TEST_CHROME || (process.platform === 'win32' && existsSync(installedChrome) ? installedChrome : undefined);
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  }
  return browser;
}

before(async () => {
  mkdirSync('.wrangler', { recursive: true });
  const result = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'pages', 'functions', 'build', '--outdir', workerDir], {
    encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: resolve('.wrangler/wrangler-test.log') },
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  mf = new Miniflare(workerOptions());
  base = new URL(await mf.ready);
  const db = await mf.getD1Database('MAPS_DB');
  await db.batch(migration.split(';').map((line) => line.trim()).filter(Boolean).map((sql) => db.prepare(sql)));
});

after(async () => {
  await browser?.close();
  await mf?.dispose();
});

function request(route, method = 'GET', body, options = {}) {
  const headers = new Headers(options.headers);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const url = new URL(route, base);
  return fetch(url, { method, headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
}

test('visitor location endpoint uses per-request Cloudflare metadata and safely falls back locally', async () => {
  const calls = outboundRequests.length;
  for (const [city, country, latitude, longitude] of [['Delhi', 'IN', '28.6139', '77.2090'], ['London', 'GB', '51.5074', '-0.1278']]) {
    const response = await mf.dispatchFetch(new URL('/api/map-tool/location', base), {
      cf: { city, country, latitude, longitude }, headers: { 'CF-Connecting-IP': '192.0.2.99' },
    });
    assert.deepEqual(await response.json(), { location: { city, country, lat: Number(latitude), lng: Number(longitude) } });
    assert.match(response.headers.get('Cache-Control'), /private.*no-store/);
    assert.equal(response.headers.get('Cloudflare-CDN-Cache-Control'), 'no-store');
  }
  assert.deepEqual(await (await request('/api/map-tool/location')).json(), { location: null });
  assert.equal(outboundRequests.length, calls);
});

test('map API validates input, saves to D1, keeps credentials private, and authorizes edits and deletion', async () => {
  const create = (configuration, verification = 'publish-map') => request('/api/maps', 'POST', { configuration, verification });
  assert.equal((await request('/api/maps', 'POST', '{ malformed')).status, 400);
  assert.equal((await request('/api/maps', 'POST', '"' + 'x'.repeat(270000) + '"')).status, 413);
  assert.equal((await create({ ...draft, markers: [{ ...marker, lat: 95 }] })).status, 422);
  assert.equal((await create({ ...draft, markers: [{ ...marker, website: 'javascript:alert(1)' }] })).status, 422);
  assert.equal((await create({ ...draft, markers: Array(21).fill(marker) })).status, 422);
  assert.equal((await create(draft, 'invalid')).status, 403);
  const response = await create(draft);
  assert.equal(response.status, 201, await response.clone().text());
  created = await response.json();
  assert.match(created.id, /^[a-f0-9]{32}$/);
  assert.match(created.token, /^[a-f0-9]{64}$/);
  const path = `/api/maps/${created.id}`;
  const publicMap = await request(path);
  assert.match(publicMap.headers.get('Cache-Control'), /s-maxage=60/);
  const data = await publicMap.json();
  assert.deepEqual(Object.keys(data).sort(), ['configuration', 'id']);
  assert.equal(data.configuration.markers[0].description, marker.description);
  const db = await mf.getD1Database('MAPS_DB');
  const row = await db.prepare('SELECT edit_token_hash FROM maps WHERE id = ?').bind(created.id).first();
  assert.notEqual(row.edit_token_hash, created.token);
  assert.equal((await request(path, 'DELETE')).status, 401);
  assert.equal((await request(path, 'PATCH', draft, { headers: { Authorization: `Bearer ${'b'.repeat(64)}` } })).status, 403);
  assert.equal((await request(path, 'DELETE', undefined, { headers: { Authorization: `Bearer ${'b'.repeat(64)}` } })).status, 403);
  const headers = { Authorization: `Bearer ${created.token}` };
  assert.equal((await request(path, 'PATCH', { ...draft, title: 'Updated map' }, { headers })).status, 200);
  const recovery = await request('/api/map-tool/recover', 'POST', { id: created.id }, { headers });
  assert.equal((await recovery.json()).configuration.title, 'Updated map');
  const embed = await request(`/embed/${created.id}`);
  assert.equal(embed.status, 200);
  assert.match(embed.headers.get('Content-Security-Policy'), /frame-ancestors \*/);
  assert.match(embed.headers.get('X-Robots-Tag'), /noindex/);
  const embedHtml = await embed.text();
  assert.doesNotMatch(embedHtml, /googletagmanager|Map Embed Code.{0,20}<\/a>|<img src=x/);
  assert.ok(embedHtml.includes('\\u003cimg src=x'));
  assert.ok(!embedHtml.includes(created.token));
  assert.equal((await request(path, 'DELETE', undefined, { headers })).status, 204);
  assert.equal((await request(path)).status, 404);
  assert.equal((await request(`/embed/${created.id}`)).status, 404);
});

test('geocode requires verification, validates inputs, caches resolved searches, and rate-limits repeated use', async () => {
  const geocode = (query, headers = {}) => request('/api/geocode', 'POST', { query, mode: 'search' }, { headers });
  assert.equal((await geocode('Museum')).status, 403);
  assert.equal((await geocode('x')).status, 422);
  const network = { 'CF-Connecting-IP': '192.0.2.7' };
  const session = await request('/api/map-tool/session', 'POST', { verification: 'geocode' }, { headers: network });
  assert.equal(session.status, 200, await session.clone().text());
  const headers = { ...network, 'X-Geocode-Session': (await session.json()).session };
  const match = await geocode('Museum', headers);
  assert.equal(match.status, 200, `${await match.clone().text()} (upstream calls ${photonRequests}, ${outboundRequests.join(', ')})`);
  assert.equal((await match.json()).results[0].title, 'Brooklyn Museum');
  assert.deepEqual((await (await geocode('Unknown', headers)).json()).results, []);
  assert.equal((await geocode('Busy provider', headers)).status, 429);
  assert.equal((await geocode('Broken provider', headers)).status, 503);
  assert.equal((await geocode('Redirected provider', headers)).status, 503);
  assert.ok(!outboundRequests.some((url) => url.startsWith('elsewhere.example.org')));
  const db = await mf.getD1Database('MAPS_DB');
  assert.ok((await db.prepare('SELECT count(*) AS total FROM map_geocodes').first()).total > 0);
  await db.prepare("UPDATE map_rate_limits SET count = 29, window = (unixepoch() / 60) * 60 WHERE key LIKE 'geocode:%'").run();
  assert.equal((await geocode('Museum', headers)).status, 200);
  assert.equal((await geocode('Museum', headers)).status, 429);
});

test('configured Photon endpoints enable search while optional modes require explicit opt-in', async () => {
  for (const [endpoint, enabled] of [['', false], ['https://photon.komoot.io', true], ['https://photon.example.org', true]]) {
    const local = new Miniflare(workerOptions({ PHOTON_BASE_URL: endpoint, PHOTON_ALLOW_AUTOCOMPLETE: 'false', PHOTON_ALLOW_BULK: 'false' }));
    try {
      const testOrigin = await local.ready;
      const response = await fetch(new URL('/api/map-tool/config', testOrigin));
      const config = await response.json();
      assert.deepEqual([config.geocoding, config.geocodeAutocomplete, config.geocodeBulk], [enabled, false, false]);
      assert.ok(!('tileKey' in config));
      for (const mode of ['autocomplete', 'bulk']) {
        const refused = await local.dispatchFetch(new URL('/api/geocode', testOrigin), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'Brooklyn', mode }),
        });
        assert.equal(refused.status, enabled ? 403 : 503);
      }
    } finally { await local.dispose(); }
  }
});

test('static SEO routes are unique, indexed, internally linked, and preserve the Google Maps workflow', async () => {
  const retired = {
    '/create-map-with-multiple-pins/': 'three-pin-example',
    '/custom-map-with-multiple-pins/': 'customize-pins',
    '/guides/how-to-map-multiple-locations/': 'import-locations',
  };
  const sitemap = readFileSync(join(dist, 'sitemap-0.xml'), 'utf8');
  const redirects = readFileSync(join(dist, '_redirects'), 'utf8').trim().split(/\r?\n/);
  const toolHtml = readFileSync(join(dist, tool, 'index.html'), 'utf8');
  const headerRules = readFileSync(join(dist, '_headers'), 'utf8');
  const site = 'https://map-embed-code.com';
  const titles = new Set();
  const descriptions = new Set();
  for (const [locale, prefix] of Object.entries(localePrefixes)) {
    for (const path of [tool, ...guidePages]) {
      const route = prefix + path;
      const html = readFileSync(join(dist, route, 'index.html'), 'utf8');
      titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
      descriptions.add(html.match(/<meta name="description" content="([^"]+)"/)[1]);
      assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
      assert.ok(html.includes(`<html lang="${locale}"`));
      assert.ok(html.includes(`rel="canonical" href="${site}${route}"`));
      assert.ok(html.includes(`href="${prefix}${path === tool ? guide : tool}"`));
      assert.ok(html.includes(`"inLanguage":"${locale}"`));
      assert.ok(sitemap.includes(`<loc>${site}${route}</loc>`));
      const structuredData = parseStructuredData(html);
      const breadcrumbs = structuredData.find((item) => item['@type'] === 'BreadcrumbList');
      assert.equal(breadcrumbs?.itemListElement.at(-1).item, site + route);
      if (path === tool) {
        const application = structuredData.find((item) => item['@type'] === 'WebApplication');
        assert.equal(application?.url, site + route);
        assert.equal(application.inLanguage, locale);
        assert.equal(application.applicationCategory, 'DeveloperApplication');
        assert.equal(application.operatingSystem, 'Any');
        assert.deepEqual(application.offers, { '@type': 'Offer', price: '0', priceCurrency: 'USD' });
        assert.deepEqual(application.isPartOf, { '@type': 'WebSite', name: 'Map Embed Code', url: site + '/' });
        assert.equal(application.featureList.length, 6);
        assert.match(application.featureList.join(' '), /CSV/);
      } else {
        const article = structuredData.find((item) => item['@type'] === 'Article');
        assert.deepEqual(structuredData.map((item) => item['@type']).sort(), ['Article', 'BreadcrumbList']);
        assert.equal(article?.url, site + route);
        assert.equal(article.mainEntityOfPage['@id'], site + route);
        assert.equal(article.inLanguage, locale);
        assert.equal(article.author.name, 'Map Embed Code');
        assert.equal(article.publisher.url, site + '/');
        assert.ok(existsSync(join(dist, new URL(article.image).pathname)));
        assert.deepEqual(breadcrumbs.itemListElement.map((crumb) => crumb.item), [site + prefix + '/', site + prefix + '/guides/', site + route]);
        for (const [field, property] of [['datePublished', 'published_time'], ['dateModified', 'modified_time']]) {
          const date = html.match(new RegExp(`<meta property="article:${property}" content="([^"]+)"`))?.[1];
          assert.equal(article[field], date);
        }
      }
      if (path === tool) assert.doesNotMatch(html, /id="mm-bulk"|id="mm-paste-fields"|name="website"/);
      for (const [alternate, target] of Object.entries({ ...localePrefixes, 'x-default': '' })) {
        assert.ok(html.includes(`rel="alternate" hreflang="${alternate}" href="${site}${target}${path}"`));
      }
    }
    const index = readFileSync(join(dist, prefix, 'guides', 'index.html'), 'utf8');
    const collection = parseStructuredData(index).find((item) => item['@type'] === 'CollectionPage');
    assert.equal(collection?.url, site + prefix + '/guides/');
    assert.equal(collection.inLanguage, locale);
    assert.equal(collection.mainEntity['@type'], 'ItemList');
    const visibleCards = Array.from(index.matchAll(/href="([^"]+)" class="guide-card card"/g), ([, href]) => site + href);
    const listedGuides = collection.mainEntity.itemListElement;
    assert.equal(visibleCards.length, guidePages.length);
    assert.deepEqual(listedGuides.map(({ url }) => url), visibleCards);
    assert.deepEqual(listedGuides.map(({ position }) => position), [1, 2, 3, 4]);
    assert.ok(index.includes(`href="${prefix}${guide}"`));
    assert.ok(index.includes(`href="${prefix}${tool}#import-locations"`));
    assert.ok(headerRules.replaceAll('\r', '').includes(`\n${prefix}${tool}\n  Content-Security-Policy: ${toolHeaders}`));
  }
  const routeCount = Object.keys(localePrefixes).length * (guidePages.length + 1);
  assert.equal(titles.size, routeCount);
  assert.equal(descriptions.size, routeCount);
  for (const [route, anchor] of Object.entries(retired)) {
    assert.ok(!existsSync(join(dist, route, 'index.html')), `Retired page was built: ${route}`);
    assert.ok(!sitemap.includes(route), `Retired page is in the sitemap: ${route}`);
    assert.ok(toolHtml.includes(`id="${anchor}"`));
    for (const path of [route, route.slice(0, -1)]) assert.ok(redirects.includes(`${path} ${tool}#${anchor} 301`));
  }
  assert.doesNotMatch(sitemap, /\/map-viewer|\/embed\/|\/map\//);
  for (const screenshot of ['native-multiple-map-editor.webp', 'native-multiple-map-marker-editor.webp']) {
    assert.ok(existsSync(join(dist, 'guides', screenshot)), 'Missing tutorial screenshot ' + screenshot);
  }
  for (const route of ['/', '/es/', '/de/']) {
    const html = readFileSync(join(dist, route, 'index.html'), 'utf8');
    assert.match(html, /maps\.google\.com/);
    assert.doesNotMatch(html, /leaflet-|maplibre|openfreemap/i);
  }
});

test('Spanish and German guides open their localized editors and update locations in that language', async () => {
  await browserForMaps();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await mockTiles(context);
    await context.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    for (const [lang, example, coordinates, name, save, listLabel, addedStatus] of [
      ['es', 'Abrir el ejemplo de tres marcadores', 'Introducir coordenadas', 'Nombre de la ubicación', 'Guardar ubicación', 'Mostrar Museo en el mapa', 'Se añadió Museo.'],
      ['de', 'Beispiel mit drei Markierungen öffnen', 'Koordinaten eingeben', 'Name des Standorts', 'Standort speichern', 'Museo auf der Karte anzeigen', 'Museo wurde hinzugefügt.'],
    ]) {
      const prefix = localePrefixes[lang];
      await page.goto(new URL(`${prefix}/guides/`, base).href);
      await page.locator(`.guide-card[href="${prefix}${guide}"]`).click();
      await page.locator(`.mm-reading a[href="${prefix}${tool}"]`).first().click();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      await page.locator('#mm-canvas .maplibregl-canvas').waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      await page.getByRole('link', { name: example }).click();
      assert.equal(await page.locator('#mm-locations > li').count(), 3);
      await page.getByRole('button', { name: coordinates, exact: true }).click();
      const dialog = page.locator('#mm-marker-dialog');
      await dialog.getByLabel(name).fill('Museo');
      await dialog.locator('[name=lat]').fill('40.67');
      await dialog.locator('[name=lng]').fill('-73.96');
      await dialog.getByRole('button', { name: save }).click();
      await page.getByRole('button', { name: listLabel, exact: true }).waitFor();
      assert.equal(await page.locator('#mm-edit-status').textContent(), addedStatus);
    }
  } finally {
    await context.close();
  }
});

test('the consolidated guide opens three numbered example pins and preserves an existing draft', async () => {
  await browserForMaps();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await mockTiles(context);
    await context.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(new URL(`${tool}#three-pin-example`, base).href);
    const canvas = page.locator('#mm-canvas .maplibregl-canvas');
    await canvas.waitFor();
    const example = page.getByRole('link', { name: 'Open the three-pin example' });
    await example.click();
    const points = ['Central Park', 'New York Public Library', 'Brooklyn Bridge'];
    const pins = page.locator('#mm-canvas .mm-map-marker');
    assert.deepEqual(await pins.allTextContents(), ['1', '2', '3']);
    assert.equal(await page.locator(':focus').getAttribute('id'), 'mm-live-preview');
    await page.waitForFunction(() => {
      const mapBox = document.querySelector('#mm-canvas .maplibregl-canvas')?.getBoundingClientRect();
      return mapBox && mapBox.height > 0 && mapBox.top >= 0 && mapBox.bottom <= window.innerHeight;
    });
    for (const [index, title] of points.entries()) {
      await pins.nth(index).click();
      await page.locator('.maplibregl-popup-content').getByText(title, { exact: true }).waitFor();
      await page.locator('.maplibregl-popup-close-button').click();
    }
    const editor = page.locator('#mm-marker-dialog');
    await page.getByRole('button', { name: 'Edit Central Park', exact: true }).click();
    await editor.getByLabel('Location title').fill('My meetup location');
    await editor.getByRole('button', { name: 'Save Location' }).click();
    const tabOpened = page.waitForEvent('popup');
    await example.click();
    const fresh = await tabOpened;
    await fresh.getByRole('button', { name: 'Show Central Park on the map' }).waitFor();
    assert.equal(new URL(fresh.url()).searchParams.get('example'), 'nyc');
    assert.equal(await page.getByRole('button', { name: 'Show My meetup location on the map' }).count(), 1);
    assert.equal(await page.locator('#mm-locations > li').count(), 3);
  } finally {
    await context.close();
  }
});

test('editor and viewer work in a browser, including mobile layout and a cross-origin iframe', async () => {
  await browserForMaps();
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(15000);
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?*', (route) => route.fulfill({
    contentType: 'application/javascript', body: 'window.turnstile = { render(_el, opts) { setTimeout(() => opts.callback(opts.action), 50); return "fixture"; }, remove() {} };',
  }));
  await mockTiles(page);
  await page.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto(new URL(tool, base).href);
  await page.locator('#mm-canvas.maplibregl-map canvas').waitFor();
  await page.getByRole('link', { name: 'OpenFreeMap', exact: true }).waitFor();
  assert.ok(styleRequests.includes(`${styleHost}/styles/liberty`));
  await page.getByRole('button', { name: 'Enter Coordinates' }).click();
  const editor = page.locator('#mm-marker-dialog');
  await editor.getByLabel('Location title').fill('Coordinate pin');
  await editor.getByLabel('Latitude').fill('40.69');
  await editor.getByLabel('Longitude').fill('-73.99');
  await editor.getByLabel('Description').fill('<img src=x onerror=alert(1)>');
  await editor.locator('select[name=color]').selectOption('purple');
  await editor.getByRole('button', { name: 'Save Location' }).click();
  await page.getByRole('button', { name: 'Fit All Locations' }).click();
  const drawingDownload = page.waitForEvent('download'); await page.locator('#mm-drawing-backup').click();
  const drawingProject = JSON.parse(readFileSync(await (await drawingDownload).path(), 'utf8'));
  assert.equal(drawingProject.format, 'map-embed-drawing'); assert.equal(drawingProject.features[0].properties.name, 'Coordinate pin');
  assert.deepEqual(drawingProject.features[0].geometry.coordinates, [-73.99, 40.69]);
  assert.equal(drawingProject.features[0].properties.stroke, '#7540a0'); assert.ok(!('token' in drawingProject));
  await page.getByRole('button', { name: 'Show Coordinate pin on the map' }).click();
  await page.locator('.maplibregl-popup-content').getByText('<img src=x onerror=alert(1)>', { exact: true }).waitFor();
  assert.equal(await page.locator('.maplibregl-popup-content img').count(), 0);
  await page.locator('.maplibregl-popup-close-button').click();
  const pin = page.locator('.mm-map-marker').first();
  await pin.scrollIntoViewIfNeeded();
  const bounds = await pin.boundingBox();
  assert.ok(bounds);
  await page.mouse.move(bounds.x + 15, bounds.y + 15);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 65, bounds.y + 40, { steps: 10 });
  await page.mouse.up();
  await page.getByText('Moved Coordinate pin.').waitFor();
  await page.getByRole('button', { name: 'Edit Coordinate pin' }).click();
  await editor.getByLabel('Description').fill('Updated marker description');
  await editor.getByRole('button', { name: 'Save Location' }).click();
  await page.getByRole('button', { name: 'Add Pin on Map' }).click();
  await page.locator('#mm-canvas').click({ position: { x: 360, y: 285 } });
  await editor.getByLabel('Location title').fill('Map click pin');
  await editor.getByRole('button', { name: 'Save Location' }).click();
  await page.getByRole('button', { name: 'Move Map click pin up' }).click();
  await page.getByRole('button', { name: 'Delete Map click pin' }).click();
  await page.getByLabel('Search by Address').fill('Brooklyn Museum');
  await page.getByRole('button', { name: 'Add Location', exact: true }).click();
  await page.getByRole('button', { name: 'Add Brooklyn Museum, 200 Eastern Parkway, Brooklyn, NY' }).click();
  await page.getByLabel('Search by Address').fill('Brooklyn Mu');
  await page.getByRole('button', { name: 'Add Brooklyn Museum, 200 Eastern Parkway, Brooklyn, NY' }).waitFor();
  await page.getByLabel('Search by Address').press('Escape');
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const importer = page.locator('#mm-import-dialog');
  await importer.locator('input[type=file]').setInputFiles({
    name: 'addresses.csv', mimeType: 'text/csv',
    buffer: Buffer.from('address,description\nBrooklyn Museum,Group visit\nUnknown address,'),
  });
  await importer.getByRole('button', { name: 'Preview Locations' }).click();
  await importer.getByRole('button', { name: 'Add Locations', exact: true }).click();
  await importer.getByText(/1 added.*1 still need attention/).waitFor();
  await importer.getByText('Edit this row').click();
  await importer.getByLabel('Address', { exact: true }).fill('Brooklyn Museum, NY');
  await importer.getByRole('button', { name: 'Add or Retry Remaining Locations' }).click();
  await importer.getByText(/All locations are on the map/).waitFor();
  await importer.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Import CSV' }).click();
  await importer.locator('input[type=file]').setInputFiles(join('public', 'examples', 'multiple-map-locations.csv'));
  await importer.getByRole('button', { name: 'Preview Locations' }).click();
  await importer.getByText(/3 locations ready to review/).waitFor();
  const beforeCsv = photonRequests;
  await importer.getByRole('button', { name: 'Add Locations', exact: true }).click();
  await importer.getByText(/3 added/).waitFor();
  assert.equal(photonRequests, beforeCsv);
  await importer.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Edit Delhi' }).click();
  assert.equal(await editor.locator('input[type=color]').inputValue(), '#e63946');
  await editor.getByLabel('Marker icon').selectOption('circle');
  await editor.getByRole('button', { name: 'Save Location' }).click();
  await page.locator('#mm-settings-panel summary').click();
  await page.getByLabel('Fit markers on load').uncheck();
  await page.getByLabel('Default zoom').fill('2');
  await page.getByLabel('Default zoom').press('Tab');
  const grouped = page.getByRole('button', { name: /Zoom to \d+ grouped locations/ }).first();
  await grouped.waitFor();
  await grouped.press('Enter');
  for (const [value, style] of [['bright', 'bright'], ['light', 'positron']]) {
    await Promise.all([
      page.waitForResponse((response) => response.url() === `${styleHost}/styles/${style}`),
      page.getByLabel('Map style').selectOption(value),
    ]);
  }
  const allStyles = [`${styleHost}/styles/liberty`, `${styleHost}/styles/bright`, `${styleHost}/styles/positron`];
  for (const expected of allStyles) {
    for (let attempt = 0; !styleRequests.includes(expected) && attempt < 25; attempt++) await new Promise((done) => setTimeout(done, 60));
    assert.ok(styleRequests.includes(expected), expected);
  }
  const mapTitle = '"Harbor" & <Parks>';
  await page.getByLabel('Map title').fill(mapTitle);
  await page.getByRole('button', { name: 'Generate Map & Embed Code' }).click();
  await page.getByText(/Map saved/).waitFor();
  const url = await page.getByLabel('Shareable map URL').inputValue();
  const code = await page.getByLabel('HTML iframe').inputValue();
  assert.match(code, /width="100%"/);
  const startDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Recovery File' }).click();
  const recoveryPath = await (await startDownload).path();
  const { id, token } = JSON.parse(readFileSync(recoveryPath, 'utf8'));
  const mapPath = `/api/maps/${id}`;
  const { configuration } = await (await request(mapPath)).json();
  const legacyWebsite = 'https://example.org/museum';
  configuration.markers.find(({ title }) => title === 'Coordinate pin').website = legacyWebsite;
  assert.equal((await request(mapPath, 'PATCH', configuration, { headers: { Authorization: `Bearer ${token}` } })).status, 200);
  await page.reload();
  await page.locator('#mm-canvas.maplibregl-map canvas').waitFor();
  await page.locator('#mm-recovery-file').setInputFiles({ name: 'recovery.json', mimeType: 'application/json', buffer: readFileSync(recoveryPath) });
  await page.getByText(/Map opened for editing/).waitFor();
  await page.getByRole('button', { name: 'Edit Coordinate pin' }).click();
  assert.equal(await editor.locator('[name=website]').count(), 0);
  await editor.getByLabel('Description').fill('Updated legacy location');
  await editor.getByRole('button', { name: 'Save Location' }).click();
  await page.locator('#mm-settings-panel summary').click();
  await page.getByLabel('Responsive width').uncheck();
  await page.getByLabel('Fixed width (px)', { exact: true }).fill('600');
  await page.getByLabel('Height (px)', { exact: true }).fill('300');
  await page.getByLabel('Map title').fill('Recovered map');
  await page.getByRole('button', { name: 'Save Map Changes' }).click();
  await page.getByText(/Map saved/).waitFor();
  const updatedMap = await (await request(mapPath)).json();
  const updatedMarker = updatedMap.configuration.markers.find(({ title }) => title === 'Coordinate pin');
  assert.equal(updatedMarker.website, legacyWebsite);
  assert.equal(updatedMarker.description, 'Updated legacy location');
  const fixedCode = await page.getByLabel('HTML iframe').inputValue();
  const shared = await browser.newPage({ viewport: { width: 390, height: 844 } });
  shared.setDefaultTimeout(15000);
  await mockTiles(shared);
  await shared.goto(url);
  await shared.getByRole('heading', { name: 'Recovered map' }).waitFor();
  if (process.env.MAP_CAPTURE_SCREENSHOTS === '1' || !existsSync('.wrangler/migrated-map-editor.png')) {
    const capture = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    await capture.route('**/api/map-tool/config', (route) => route.fulfill({ json: { markerLimit: 20, turnstileSiteKey: '', geocoding: false } }));
    await capture.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
    await mockTiles(capture);
    await capture.goto(new URL(`${tool}?example=nyc`, base).href);
    await capture.locator('#mm-canvas.maplibregl-map .mm-map-marker').first().waitFor();
    await capture.locator('.mm-workspace').screenshot({ path: '.wrangler/migrated-map-editor.png', animations: 'disabled' });
    await capture.getByRole('button', { name: 'Edit Central Park' }).click();
    await capture.locator('#mm-marker-dialog').screenshot({ path: '.wrangler/migrated-marker-editor.png', animations: 'disabled' });
    await capture.close();
  }
  const host = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${code}${fixedCode}
      <style>
        .mapouter{position:relative;text-align:right;width:100%;aspect-ratio:600/450;}
        .gmap_canvas{overflow:hidden;background:none!important;width:100%;height:100%;}
        .gmap_iframe{display:block;width:100%!important;height:100%!important;}
        .gmap_canvas a{display:inline-block;}
      </style>`);
  });
  await new Promise((done) => host.listen(0, '127.0.0.1', done));
  try {
    const thirdParty = `http://127.0.0.1:${host.address().port}`;
    assert.notEqual(new URL(url).origin, thirdParty);
    await shared.goto(thirdParty);
    const embedUrl = new URL(url);
    embedUrl.pathname = embedUrl.pathname.replace(/^\/map\//, '/embed/');
    const frames = shared.locator('.mapouter > .gmap_canvas > .gmap_iframe');
    assert.equal(await frames.count(), 2);
    for (const [index, expectedTitle, expectedWidth, height] of [[0, mapTitle, '100%', 450], [1, 'Recovered map', '600', 300]]) {
      const iframe = frames.nth(index);
      for (const [name, value] of Object.entries({
        frameborder: '0', scrolling: 'no', marginheight: '0', marginwidth: '0',
        src: embedUrl.href, title: expectedTitle, referrerpolicy: 'strict-origin-when-cross-origin',
        allowfullscreen: '', loading: 'lazy', width: expectedWidth, height: String(height),
      })) assert.equal(await iframe.getAttribute(name), value, name);
    }
    const credits = shared.locator('.mapouter > .gmap_canvas > a[href="https://map-embed-code.com/"][hidden]');
    assert.deepEqual(await credits.allTextContents(), ['map-embed-code.com', 'map-embed-code.com']);
    for (const credit of await credits.all()) assert.ok(await credit.isHidden());
    const embedded = shared.frameLocator('iframe.gmap_iframe').first();
    await embedded.locator('#viewer.maplibregl-map canvas').waitFor();
    await embedded.getByRole('link', { name: 'OpenFreeMap', exact: true }).waitFor();
    assert.equal(await embedded.locator('.mm-cluster-count').count(), 0);
    await embedded.locator('.mm-map-marker:not([hidden])').first().click();
    await embedded.locator('.maplibregl-popup-content').waitFor();
    for (const width of [900, 390]) {
      await shared.setViewportSize({ width, height: 844 });
      const available = await shared.evaluate(() => document.body.clientWidth);
      assert.equal((await frames.nth(0).boundingBox()).width, available);
      assert.equal((await frames.nth(1).boundingBox()).width, Math.min(600, available));
      assert.equal((await frames.nth(0).boundingBox()).height, 450);
      assert.equal((await frames.nth(1).boundingBox()).height, 300);
    }
  } finally { await new Promise((done) => host.close(done)); }
  await page.getByRole('button', { name: 'Delete Saved Map' }).click();
  await page.getByText(/Map deleted/).waitFor();
  await shared.goto(url);
  await shared.getByText(/This map is unavailable/).waitFor();
  await shared.route('**/api/map-tool/config', (route) => route.fulfill({ json: { markerLimit: 20, turnstileSiteKey: '', geocoding: false } }));
  await shared.goto(new URL(tool, base).href);
  await shared.locator('#mm-canvas.maplibregl-map canvas').waitFor();
  assert.equal(await shared.evaluate(() => document.documentElement.scrollWidth), 390);
  const paused = shared.locator('#mm-import-dialog');
  const beforeFallback = photonRequests;
  await shared.getByRole('button', { name: 'Import CSV' }).click();
  await paused.locator('input[type=file]').setInputFiles({
    name: 'addresses.csv', mimeType: 'text/csv', buffer: Buffer.from('address\n"New Delhi, India"'),
  });
  await paused.getByRole('button', { name: 'Preview Locations' }).click();
  await paused.getByRole('button', { name: 'Add Locations', exact: true }).click();
  await paused.getByText(/CSV address lookup is unavailable. Enter latitude/).waitFor();
  await paused.getByText('Edit this row').click();
  await paused.getByLabel('Latitude').fill('28.6139');
  await paused.getByLabel('Longitude').fill('77.2090');
  await paused.getByRole('button', { name: 'Add or Retry Remaining Locations' }).click();
  await paused.getByText(/1 added/).waitFor();
  assert.equal(photonRequests, beforeFallback);
  await shared.goto(new URL('/', base).href);
  await shared.getByRole('button', { name: 'Generate Code', exact: true }).click();
  assert.match(await shared.locator('#embed-code-output').textContent(), /<iframe[\s\S]*maps\.google\.com/);
});

// Independent Mercator calculation checks geographical placement, not just matching form text.
function displacedCoordinates(lat, lng, dx, dy, zoom) {
  const world = 512 * 2 ** zoom;
  const y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 + dy / world;
  return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, lng: lng + dx / world * 360 };
}

async function locationTestPage(viewport = { width: 1360, height: 1000 }) {
  const page = await (await browserForMaps()).newPage({ viewport });
  page.setDefaultTimeout(10000);
  await mockTiles(page);
  await page.route('**/api/map-tool/config', (route) => route.fulfill({ json: { markerLimit: 20, turnstileSiteKey: '', geocoding: false } }));
  await page.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
  await page.addInitScript(() => {
    window.locationCalls = 0;
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition(success, error) {
      window.locationCalls++;
      window.locationSuccess = success;
      window.locationError = error;
    } } });
  });
  return page;
}

async function readyForLocation(page) {
  await page.waitForFunction(() => document.querySelector('#mm-map-pick')?.disabled === false);
}

async function probeCamera(page, center, zoom) {
  assert.equal(await page.locator('#mm-locations li').count(), 0);
  assert.equal(await page.locator('.mm-map-marker').count(), 0);
  await page.locator('#mm-map-pick').click();
  const canvas = page.locator('#mm-canvas canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const x = Math.round(box.x + box.width / 2 + 65), y = Math.round(box.y + box.height / 2 + 40);
  await page.mouse.click(x, y);
  const form = page.locator('#mm-marker-dialog');
  await form.waitFor();
  const actual = { lat: Number(await form.getByLabel('Latitude').inputValue()), lng: Number(await form.getByLabel('Longitude').inputValue()) };
  const expected = displacedCoordinates(center.lat, center.lng, x - box.x - box.width / 2, y - box.y - box.height / 2, zoom);
  assert.ok(Math.abs(actual.lat - expected.lat) < 0.000003 && Math.abs(actual.lng - expected.lng) < 0.000003, JSON.stringify({ actual, expected, zoom }));
  return form;
}

test('visitor city positions empty maps at city zoom with no permission request, marker, or stored location', async () => {
  for (const [lat, lng, width] of [[28.6139, 77.209, 1360], [19.076, 72.8777, 1360], [51.5074, -0.1278, 390], [40.7128, -74.006, 1360]]) {
    const page = await locationTestPage({ width, height: 1000 });
    const calls = [];
    page.on('request', (req) => { if (/\/api\//.test(req.url())) calls.push(req.url()); });
    await page.route('**/api/map-tool/location', (route) => route.fulfill({ json: { location: { lat, lng } } }));
    try {
      await page.goto(new URL(tool, base).href);
      await readyForLocation(page);
      assert.equal(await page.evaluate(() => window.locationCalls), 0);
      assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
      await probeCamera(page, { lat, lng }, width < 600 ? 11 : 12);
      assert.equal(calls.filter((url) => url.endsWith('/location')).length, 1);
      assert.ok(calls.every((url) => /\/api\/map-tool\/(location|config)$/.test(url)));
    } finally { await page.close(); }
  }
});

test('visitor location failures and invalid data leave the fallback map usable', async () => {
  for (const response of [{ json: { location: null } }, { json: { location: { lat: 95, lng: 77 } } }, { status: 503, body: 'unavailable' }]) {
    const page = await locationTestPage();
    await page.route('**/api/map-tool/location', (route) => route.fulfill(response));
    try {
      await page.goto(new URL(tool, base).href);
      await readyForLocation(page);
      await probeCamera(page, { lat: 20, lng: 0 }, 2);
      assert.equal(await page.evaluate(() => window.locationCalls), 0);
    } finally { await page.close(); }
  }
});

// Deliberately let a mocked fetch resolve after abort, so guards also cover already-buffered responses.
async function deferVisitorLocation(page) {
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (input, init) => {
      if (input !== '/api/map-tool/location') return original(input, init);
      window.visitorAborted = false;
      init.signal.addEventListener('abort', () => { window.visitorAborted = true; });
      return new Promise((resolve) => {
        window.releaseVisitor = () => resolve(new Response(JSON.stringify({ location: { lat: 28.6139, lng: 77.209 } }), { headers: { 'Content-Type': 'application/json' } }));
      });
    };
  });
}

test('late visitor responses and timeouts never override map gestures, searches, or location editing', async () => {
  for (const action of ['pan', 'zoom', 'search', 'edit', 'timeout']) {
    const page = await locationTestPage();
    await deferVisitorLocation(page);
    try {
      await page.goto(new URL(tool, base).href);
      await readyForLocation(page);
      const canvas = page.locator('#mm-canvas canvas');
      if (action === 'pan') {
        await canvas.scrollIntoViewIfNeeded();
        const box = await canvas.boundingBox();
        await page.mouse.move(box.x + 100, box.y + 100);
        await page.mouse.down();
        await page.mouse.move(box.x + 160, box.y + 130, { steps: 10 });
        await page.mouse.up();
      } else if (action === 'zoom') await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
      else if (action === 'search') {
        await page.locator('#mm-query').evaluate((input) => { input.disabled = false; });
        await page.locator('#mm-query').fill('Looking for a place');
      } else if (action === 'edit') await page.locator('#mm-coordinates').click();
      else await page.waitForFunction(() => window.visitorAborted === true);
      assert.equal(await page.evaluate(() => window.visitorAborted), true);
      await page.evaluate(() => window.releaseVisitor());
      await page.waitForTimeout(100); // Let the deliberately late response reach the editor callback.
      if (action === 'edit') {
        await page.locator('#mm-marker-dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
      }
      if (action === 'pan') {
        // The pan moves west of the fallback center; a Delhi response would jump far east.
        await page.waitForTimeout(500);
        await page.locator('#mm-map-pick').click();
        await canvas.click({ position: { x: 200, y: 200 } });
        assert.ok(Number(await page.locator('#mm-marker-dialog [name=lng]').inputValue()) < 0);
      } else {
        if (action === 'zoom') await page.waitForTimeout(500);
        await probeCamera(page, { lat: 20, lng: 0 }, action === 'zoom' ? 3 : 2);
      }
    } finally { await page.close(); }
  }
});

test('Locate Me requests permission only on click, never creates a pin, and ignores stale permission results', async () => {
  const page = await locationTestPage();
  await page.route('**/api/map-tool/location', (route) => route.fulfill({ json: { location: null } }));
  try {
    await page.goto(new URL(tool, base).href);
    await readyForLocation(page);
    assert.equal(await page.evaluate(() => window.locationCalls), 0);
    await page.getByRole('button', { name: 'Locate Me', exact: true }).click();
    assert.equal(await page.evaluate(() => window.locationCalls), 1);
    await page.evaluate(() => window.locationSuccess({ coords: { latitude: 51.5074, longitude: -0.1278 } }));
    await page.getByText('Map centered on your location.', { exact: true }).waitFor();
    let form = await probeCamera(page, { lat: 51.5074, lng: -0.1278 }, 12);
    await form.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Locate Me', exact: true }).click();
    await page.evaluate(() => window.locationError({ code: 1 }));
    await page.getByText('Location unavailable. You can still move the map or place a pin.', { exact: true }).waitFor();
    form = await probeCamera(page, { lat: 51.5074, lng: -0.1278 }, 12);
    await form.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Locate Me', exact: true }).click();
    await page.locator('#mm-coordinates').click();
    await page.evaluate(() => window.locationSuccess({ coords: { latitude: 28.6139, longitude: 77.209 } }));
    await form.getByRole('button', { name: 'Cancel', exact: true }).click();
    await probeCamera(page, { lat: 51.5074, lng: -0.1278 }, 12);
    assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  } finally { await page.close(); }
});

test('visitor location is excluded from example, recovered, shared and embedded maps', async () => {
  const configuration = { ...draft, markers: [marker, { ...marker, title: 'Second pin', lat: 40.7, lng: -73.9 }] };
  const saved = await (await request('/api/maps', 'POST', { configuration, verification: 'publish-map' })).json();
  const page = await locationTestPage();
  const locationRequests = [];
  page.on('request', (req) => { if (req.url().endsWith('/api/map-tool/location')) locationRequests.push(req.url()); });
  try {
    for (const path of [`${tool}?example=nyc`, `/map/${saved.id}`, `/embed/${saved.id}`]) {
      await page.goto(new URL(path, base).href);
      await page.locator('.mm-map-marker').first().waitFor();
      assert.equal(await page.evaluate(() => window.locationCalls), 0);
    }
    assert.deepEqual(locationRequests, []);
    await deferVisitorLocation(page);
    await page.goto(new URL(tool, base).href);
    await readyForLocation(page);
    await page.locator('#mm-recovery-file').setInputFiles({ name: 'recovery.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)) });
    await page.getByText(/Map opened for editing/).waitFor();
    const before = await page.locator('.mm-map-marker').evaluateAll((pins) => pins.map((pin) => pin.style.transform));
    await page.evaluate(() => window.releaseVisitor());
    await page.waitForTimeout(100);
    assert.deepEqual(await page.locator('.mm-map-marker').evaluateAll((pins) => pins.map((pin) => pin.style.transform)), before);
    assert.equal(await page.locator('#mm-locations li').count(), 2);
  } finally {
    await page.close();
    await request(`/api/maps/${saved.id}`, 'DELETE', undefined, { headers: { Authorization: `Bearer ${saved.token}` } });
  }
});

for (const mobile of [false, true]) test(`pin drafts support ${mobile ? 'mobile touch' : 'desktop mouse'} placement, dragging, cancellation and saving without geocoding`, async () => {
  const context = await (await browserForMaps()).newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 1000 },
    isMobile: mobile, hasTouch: mobile, permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const geocodeCalls = [];
  page.on('request', (req) => { if (/geocode|photon|\/reverse/.test(req.url())) geocodeCalls.push(req.url()); });
  await page.route('**/api/map-tool/config', (route) => route.fulfill({ json: { markerLimit: 20, turnstileSiteKey: 'fixture-site-key', geocoding: true } }));
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?*', (route) => route.fulfill({
    contentType: 'application/javascript', body: 'window.turnstile = { render(_el, opts) { setTimeout(() => opts.callback(opts.action), 50); return "fixture"; }, remove() {} };',
  }));
  await page.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
  await mockTiles(page);
  const form = page.locator('#mm-marker-dialog');
  const canvas = page.locator('#mm-canvas canvas');
  const draftPin = page.locator('.mm-draft-marker');
  const list = page.locator('#mm-locations');
  const click = async (locator) => mobile ? locator.tap() : locator.click();
  const coords = async () => ({ lat: Number(await form.getByLabel('Latitude').inputValue()), lng: Number(await form.getByLabel('Longitude').inputValue()) });
  const cdp = mobile ? await context.newCDPSession(page) : undefined;
  async function drag(locator, dx, dy) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    // Start pans on empty map space, away from the saved pin at the center.
    const x = box.x + box.width / 2 - (locator === canvas ? 90 : 0);
    const y = box.y + box.height / 2 - (locator === canvas ? 70 : 0);
    if (mobile) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let step = 1; step <= 10; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * step / 10, y: y + dy * step / 10 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 10 });
      await page.mouse.up();
    }
  }
  try {
    await page.goto(new URL(tool, base).href);
    await canvas.waitFor();
    await click(page.locator('#mm-coordinates'));
    await form.getByLabel('Location title').fill('Delhi anchor');
    await form.getByLabel('Latitude').fill('28.6139');
    await form.getByLabel('Longitude').fill('77.2090');
    await draftPin.waitFor();
    await click(form.getByRole('button', { name: 'Save Location' }));
    const originalList = await list.textContent();

    // A pan must not place a marker, and both explicit cancellation and Escape work.
    await click(page.locator('#mm-map-pick'));
    assert.equal(await canvas.evaluate((el) => getComputedStyle(el).cursor), 'crosshair');
    await drag(canvas, 60, 30);
    assert.ok(await form.isHidden());
    assert.equal(await draftPin.count(), 0);
    assert.equal(await list.textContent(), originalList);
    await click(page.locator('#mm-cancel-pick'));
    await click(page.locator('#mm-fit'));
    await click(page.locator('#mm-map-pick'));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#mm-map-pick').getAttribute('aria-pressed'), 'false');

    await click(page.locator('#mm-map-pick'));
    await click(page.getByRole('button', { name: 'Open Delhi anchor', exact: true }));
    await page.locator('.maplibregl-popup-content').waitFor();
    await click(page.locator('.maplibregl-popup-content strong'));
    await click(page.locator('.maplibregl-popup-close-button'));
    assert.ok(await form.isHidden());
    await click(page.getByRole('button', { name: 'Zoom in', exact: true }));
    await page.waitForTimeout(500); // Let the navigation control's camera animation finish.
    assert.ok(await form.isHidden());

    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const x = Math.round(box.x + box.width / 2 + 65), y = Math.round(box.y + box.height / 2 + 40);
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await form.waitFor();
    const placed = await coords();
    const expected = displacedCoordinates(28.6139, 77.209, x - box.x - box.width / 2, y - box.y - box.height / 2, 13);
    assert.ok(Math.abs(placed.lat - expected.lat) < 0.000002, JSON.stringify({ placed, expected }));
    assert.ok(Math.abs(placed.lng - expected.lng) < 0.000002, JSON.stringify({ placed, expected }));
    for (const name of ['Latitude', 'Longitude']) assert.match(await form.getByLabel(name).inputValue(), /^-?\d+\.\d{6}$/);
    assert.equal(await draftPin.locator('.mm-pin').textContent(), '2');
    assert.equal(await list.textContent(), originalList);
    await form.getByLabel('Location title').fill('Selected place');
    await form.getByLabel('Description').fill('Keep this description');
    await form.getByLabel('Address').fill('Optional address');
    await form.locator('select[name=color]').selectOption('purple');
    await form.getByLabel('Marker icon').selectOption('circle');
    await page.locator('#mm-live-preview').screenshot({ path: `.wrangler/pin-placement-${mobile ? 'mobile' : 'desktop'}.png`, animations: 'disabled' });
    await drag(draftPin, 45, 25);
    const dragged = await coords();
    const expectedDrag = displacedCoordinates(placed.lat, placed.lng, 45, 25, 13);
    // MapLibre rounds DOM marker positions to screen pixels before a drag starts.
    const pixelDegrees = 360 / (512 * 2 ** 13);
    assert.ok(Math.abs(dragged.lat - expectedDrag.lat) < pixelDegrees, JSON.stringify({ dragged, expectedDrag }));
    assert.ok(Math.abs(dragged.lng - expectedDrag.lng) < pixelDegrees, JSON.stringify({ dragged, expectedDrag }));
    assert.equal(await form.getByLabel('Location title').inputValue(), 'Selected place');
    assert.equal(await form.getByLabel('Description').inputValue(), 'Keep this description');
    assert.equal(await draftPin.locator('.mm-pin--circle').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(117, 64, 160)');
    assert.equal(await list.textContent(), originalList);
    await form.getByLabel('Latitude').fill('91');
    await click(form.getByRole('button', { name: 'Save Location' }));
    assert.ok(await form.isVisible());
    assert.equal(await draftPin.count(), 0);
    await form.getByLabel('Latitude').fill('28.614000');
    await form.getByLabel('Longitude').fill('181');
    await click(form.getByRole('button', { name: 'Save Location' }));
    assert.ok(await form.isVisible());
    await form.getByLabel('Longitude').fill('77.210000');
    await draftPin.waitFor();
    const pinBox = await draftPin.boundingBox(), mapBox = await canvas.boundingBox();
    assert.ok(Math.abs(pinBox.x + pinBox.width / 2 - mapBox.x - mapBox.width / 2) < 1);
    assert.ok(Math.abs(pinBox.y + pinBox.height / 2 - mapBox.y - mapBox.height / 2) < 1);
    await click(form.getByRole('button', { name: 'Copy Coordinates' }));
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '28.614000, 77.210000');
    await click(form.getByRole('button', { name: 'Cancel', exact: true }));
    assert.equal(await draftPin.count(), 0);
    assert.equal(await list.textContent(), originalList);

    // A second visual placement saves the final dragged coordinates with no address required.
    await click(page.locator('#mm-map-pick'));
    await canvas.click({ position: { x: 100, y: 100 } });
    await form.getByLabel('Location title').fill('Saved visual pin');
    await form.getByLabel('Description').fill('Saved description');
    await form.locator('select[name=color]').selectOption('blue');
    await drag(draftPin, 30, 20);
    const finalCoords = await coords();
    await click(form.getByRole('button', { name: 'Save Location' }));
    assert.equal(await list.locator('li').count(), 2);
    await click(page.getByRole('button', { name: 'Edit Saved visual pin', exact: true }));
    await drag(draftPin, -30, -20);
    await page.keyboard.press('Escape');
    await click(page.getByRole('button', { name: 'Edit Saved visual pin', exact: true }));
    assert.deepEqual(await coords(), finalCoords);
    await click(form.getByRole('button', { name: 'Cancel', exact: true }));
    await click(page.locator('#mm-save'));
    await page.getByText(/Map saved/).waitFor();
    const url = await page.locator('#mm-share-url').inputValue();
    const id = new URL(url).pathname.split('/').pop();
    const { configuration } = await (await request(`/api/maps/${id}`)).json();
    assert.deepEqual(configuration.markers[0], { title: 'Delhi anchor', lat: 28.6139, lng: 77.209, color: 'red', icon: 'number', address: '', description: '', website: '' });
    assert.deepEqual(configuration.markers[1], { title: 'Saved visual pin', ...finalCoords, color: 'blue', icon: 'number', address: '', description: 'Saved description', website: '' });
    assert.match(await page.locator('#mm-embed-code').inputValue(), new RegExp(`/embed/${id}`));
    if (!mobile) {
      await click(page.locator('#mm-csv'));
      const importer = page.locator('#mm-import-dialog');
      await importer.locator('input[type=file]').setInputFiles({
        name: 'limit.csv', mimeType: 'text/csv',
        buffer: Buffer.from('title,lat,lon\n' + Array.from({ length: 18 }, (_, i) => `Pin ${i},28.6,77.2`).join('\n')),
      });
      await importer.getByRole('button', { name: 'Preview Locations' }).click();
      await importer.getByRole('button', { name: 'Add Locations', exact: true }).click();
      await importer.getByText(/18 added/).waitFor();
      await importer.getByRole('button', { name: 'Close', exact: true }).click();
      assert.equal(await page.locator('#mm-count').textContent(), '20 / 20');
      await click(page.locator('#mm-map-pick'));
      assert.equal(await page.locator('#mm-map-pick').getAttribute('aria-pressed'), 'false');
      await click(page.locator('#mm-coordinates'));
      assert.ok(await form.isHidden());
      assert.equal(await draftPin.count(), 0);
      assert.match(await page.locator('#mm-edit-status').textContent(), /up to 20 locations/);
    }
    assert.deepEqual(geocodeCalls, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), mobile ? 390 : 1360);
    await page.goto(new URL(`/embed/${id}`, base).href);
    await page.getByRole('button', { name: 'Open Saved visual pin', exact: true }).waitFor();
  } finally { await context.close(); }
});

for (const mobile of [false, true]) test(`manual entry and expanded map preserve the camera and draft on ${mobile ? 'mobile' : 'desktop'}`, async () => {
  const context = await (await browserForMaps()).newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 1000 }, isMobile: mobile, hasTouch: mobile,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const requests = [];
  page.on('request', (req) => { if (/geocode|photon|\/reverse/.test(req.url())) requests.push(req.url()); });
  await page.route('**/api/map-tool/config', (route) => route.fulfill({ json: { markerLimit: 20, turnstileSiteKey: '', geocoding: false } }));
  await page.route(/https:\/\/(fonts\.|www\.googletagmanager|www\.google-analytics)/, (route) => route.abort());
  await mockTiles(page);
  const preview = page.locator('#mm-live-preview');
  const canvas = page.locator('#mm-canvas canvas');
  const form = page.locator('#mm-marker-dialog');
  const primary = page.getByRole('button', { name: 'Pick a Location on Map', exact: true });
  const toolbar = page.locator('#mm-map-pick');
  const expand = page.locator('#mm-expand');
  const click = async (locator) => mobile ? locator.tap() : locator.click();
  async function markerPositions() {
    await page.waitForFunction(() => {
      const map = document.querySelector('#mm-canvas'), canvas = map.querySelector('canvas');
      return canvas.width === Math.floor(map.clientWidth * devicePixelRatio) && canvas.height === Math.floor(map.clientHeight * devicePixelRatio);
    });
    return canvas.evaluate(async (el) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rect = el.getBoundingClientRect();
      return [...document.querySelectorAll('#mm-canvas .mm-map-marker')].map((pin) => {
        const box = pin.getBoundingClientRect();
        return { x: box.x + box.width / 2 - rect.x - rect.width / 2, y: box.y + box.height / 2 - rect.y - rect.height / 2 };
      });
    });
  }
  function sameCamera(before, after) {
    assert.equal(before.length, after.length);
    before.forEach((pin, index) => {
      assert.ok(Math.abs(pin.x - after[index].x) <= 1 && Math.abs(pin.y - after[index].y) <= 1, JSON.stringify({ before, after }));
    });
  }
  try {
    await page.goto(new URL(`${tool}?example=nyc`, base).href);
    await page.getByRole('button', { name: 'Open Central Park', exact: true }).waitFor();
    await page.locator('#mm-manual-help').getByText("Can't find your address? Choose the exact location directly on the map.", { exact: true }).waitFor();
    const searchBox = await page.locator('#mm-search').boundingBox(), primaryBox = await primary.boundingBox();
    assert.ok(primaryBox.y >= searchBox.y + searchBox.height);
    assert.equal(await primary.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(47, 125, 74)');
    await page.locator('.mm-workspace').screenshot({ path: `.wrangler/manual-selection-${mobile ? 'mobile' : 'desktop'}.png`, animations: 'disabled' });
    await page.evaluate(() => { window.originalMapCanvas = document.querySelector('#mm-canvas canvas'); });
    const originalList = await page.locator('#mm-locations').textContent();
    await click(primary);
    assert.equal(await primary.getAttribute('aria-pressed'), 'true');
    assert.equal(await toolbar.getAttribute('aria-pressed'), 'true');
    await click(page.locator('#mm-cancel-pick'));
    assert.equal(await primary.getAttribute('aria-pressed'), 'false');
    const before = await markerPositions();
    await click(expand);
    assert.equal(await expand.textContent(), 'Exit Expanded View');
    assert.equal(await preview.getAttribute('aria-modal'), 'true');
    assert.equal(await page.locator('.mm-sidebar').evaluate((el) => el.inert), true);
    sameCamera(before, await markerPositions());
    const viewport = page.viewportSize(), expandedCanvas = await canvas.boundingBox();
    assert.ok(expandedCanvas.height > viewport.height * .6, JSON.stringify({ expandedCanvas, viewport }));
    await page.setViewportSize(mobile ? { width: 844, height: 390 } : { width: 1024, height: 768 });
    sameCamera(before, await markerPositions());
    await page.setViewportSize(viewport);
    sameCamera(before, await markerPositions());
    await preview.locator('a').last().focus();
    await page.keyboard.press('Tab');
    assert.ok(await preview.evaluate((el) => el.contains(document.activeElement)));
    await page.keyboard.press('Escape');
    sameCamera(before, await markerPositions());
    assert.equal(await page.locator('.mm-sidebar').evaluate((el) => el.inert), false);
    assert.equal(await expand.evaluate((el) => el === document.activeElement), true);

    await click(primary);
    await click(expand);
    assert.equal(await toolbar.getAttribute('aria-pressed'), 'true');
    await click(page.getByRole('button', { name: 'Zoom in', exact: true }));
    await page.waitForTimeout(500);
    assert.ok(await form.isHidden());
    const box = await canvas.boundingBox();
    const x = box.x + box.width / 2 + 60, y = box.y + box.height / 2 + 40;
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await form.waitFor();
    await form.getByLabel('Location title').fill('Precise manual pin');
    await form.getByLabel('Description').fill('Keep this unsaved description');
    await form.locator('select[name=color]').selectOption('purple');
    const readCoords = async () => [await form.getByLabel('Latitude').inputValue(), await form.getByLabel('Longitude').inputValue()];
    const coordinates = await readCoords();
    coordinates.forEach((value) => assert.match(value, /^-?\d+\.\d{6}$/));
    await markerPositions();
    await preview.screenshot({ path: `.wrangler/expanded-map-${mobile ? 'mobile' : 'desktop'}.png`, animations: 'disabled' });
    await click(expand);
    assert.deepEqual(await readCoords(), coordinates);
    assert.equal(await form.getByLabel('Description').inputValue(), 'Keep this unsaved description');
    assert.ok(await form.isVisible());
    await click(expand);
    const draft = page.locator('.mm-draft-marker');
    await draft.scrollIntoViewIfNeeded();
    const pin = await draft.boundingBox(), start = { x: pin.x + pin.width / 2, y: pin.y + pin.height / 2 };
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + i * 5, y: start.y + i * 3 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 30, start.y + 18, { steps: 6 });
      await page.mouse.up();
    }
    const dragged = await readCoords();
    assert.notEqual(dragged[0], coordinates[0]);
    assert.notEqual(dragged[1], coordinates[1]);
    await page.keyboard.press('Escape');
    assert.ok(await form.isVisible()); // Leaving expanded view never discards a draft.
    assert.deepEqual(await readCoords(), dragged);
    assert.equal(await page.locator('#mm-locations').textContent(), originalList);
    assert.ok(await page.evaluate(() => window.originalMapCanvas === document.querySelector('#mm-canvas canvas')));
    await click(form.getByRole('button', { name: 'Save Location', exact: true }));
    await page.getByRole('button', { name: 'Edit Precise manual pin', exact: true }).waitFor();
    assert.equal(await page.locator('#mm-locations li').count(), 4);
    assert.equal(await page.locator('.mm-sidebar').evaluate((el) => el.inert), false);
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
    assert.deepEqual(requests, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  } finally { await context.close(); }
});

test('saved Delhi map fits four distinct clickable badges in the share page and iframes', async () => {
  const id = 'bf42a30a15a684b5ea0a729318b6aefa';
  const locations = [
    { title: 'ESIC Model Hospital', lat: 28.6572872, lng: 77.1290898, color: 'green' },
    { title: "Metro Hospital and Heart Institute's Blood Bank", lat: 28.5974385, lng: 77.3379625, color: 'yellow' },
    { title: 'Adobe Systems India', lat: 28.5888039, lng: 77.344616, color: 'red' },
    { title: 'Pari Chowk', lat: 28.4631285, lng: 77.5080985, color: 'purple' },
  ];
  const configuration = { title: 'Noida Hospitals group', description: 'Hospital of Noida', markers: locations, settings: { fit: true, zoom: 12 } };
  const db = await mf.getD1Database('MAPS_DB');
  await db.prepare('INSERT INTO maps (id, title, description, configuration, edit_token_hash) VALUES (?, ?, ?, ?, ?)')
    .bind(id, configuration.title, configuration.description, JSON.stringify(configuration), 'fixture').run();
  const page = await (await browserForMaps()).newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockTiles(page);

  async function markerBounds(view) {
    const badges = view.locator('#viewer .mm-map-marker .mm-pin');
    await badges.last().waitFor({ state: 'visible' });
    return badges.evaluateAll(async (markers) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const canvas = document.querySelector('#viewer').getBoundingClientRect();
      return markers.map((badge) => {
        const rect = badge.getBoundingClientRect();
        return {
          number: badge.textContent, visible: badge.checkVisibility(),
          left: rect.left - canvas.left, right: rect.right - canvas.left,
          top: rect.top - canvas.top, bottom: rect.bottom - canvas.top,
          width: canvas.width, height: canvas.height,
        };
      });
    });
  }

  async function assertFit(view, viewport) {
    const positions = await markerBounds(view);
    assert.deepEqual(positions.map(({ number }) => number), ['1', '2', '3', '4']);
    assert.equal(await view.locator('#viewer .mm-cluster-count').count(), 0);
    for (const [index, badge] of positions.entries()) {
      assert.ok(badge.visible && Math.min(badge.left, badge.width - badge.right, badge.top, badge.height - badge.bottom) > 0, `${viewport}: ${JSON.stringify(badge)}`);
      for (const other of positions.slice(index + 1)) {
        assert.ok(badge.right <= other.left || other.right <= badge.left || badge.bottom <= other.top || other.bottom <= badge.top,
          `${viewport}: badges ${badge.number} and ${other.number} overlap`);
      }
    }
    return positions.map(({ left, top }) => [left, top]);
  }

  async function checkPopups(view) {
    for (const { title } of locations) {
      await view.getByRole('button', { name: `Open ${title}`, exact: true }).click();
      await view.locator('.maplibregl-popup-content').getByText(title, { exact: true }).waitFor();
      await view.locator('.maplibregl-popup-close-button').click();
    }
  }

  try {
    for (const [width, height] of [[1366, 768], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(new URL(`/map/${id}`, base).href);
      await assertFit(page, `share ${width} × ${height}`);
    }
    await checkPopups(page);
    const buttons = page.getByRole('list', { name: 'Map locations' });
    for (const { title } of locations) {
      await buttons.getByRole('button', { name: title, exact: true }).click();
      await page.locator('.maplibregl-popup-content').getByText(title, { exact: true }).waitFor();
      await page.getByRole('button', { name: `Open ${title}`, exact: true }).waitFor();
    }
    await page.setViewportSize({ width: 420, height: 844 });
    await markerBounds(page);
    await page.locator('.maplibregl-popup-content').getByText('Pari Chowk', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Fit All Locations' }).click();
    await assertFit(page, 'share after focusing a location');

    for (const [width, cssWidth, height] of [[1100, '100%', 450], [768, '600px', 450], [390, '350px', 300]]) {
      await page.setViewportSize({ width, height: 800 });
      const shell = new URL('/viewer-regression', base).href;
      await page.route(shell, (route) => route.fulfill({
        contentType: 'text/html',
        body: `<meta name="viewport" content="width=device-width, initial-scale=1"><iframe style="display:block;width:${cssWidth};height:${height}px;border:0" src="/embed/${id}"></iframe>`,
      }));
      await page.goto(shell);
      const embedded = page.frameLocator('iframe');
      const initial = await assertFit(embedded, `iframe ${cssWidth} × ${height}px`);
      const frame = await page.locator('iframe').boundingBox();
      const canvas = await embedded.locator('#viewer').boundingBox();
      assert.equal(canvas.width, frame.width);
      assert.equal(canvas.height, height);
      if (height === 300) {
        await embedded.locator('.mm-marker-leader:visible').first().waitFor();
        await checkPopups(embedded);
        const picker = embedded.getByLabel('Go to a location');
        for (const index of [1, 2]) {
          await picker.selectOption(String(index));
          await embedded.locator('.maplibregl-popup-content').getByText(locations[index].title, { exact: true }).waitFor();
        }
        await embedded.locator('.maplibregl-popup-close-button').click();
        const zoomIn = embedded.getByRole('button', { name: 'Zoom in', exact: true });
        for (let i = 0; i < 3; i++) await zoomIn.click();
        const zoomed = (await markerBounds(embedded)).slice(1, 3);
        assert.ok(zoomed.every((badge) => badge.left > 0 && badge.right < badge.width && badge.top > 0 && badge.bottom < badge.height));
        for (const index of [1, 2]) {
          const pin = embedded.getByRole('button', { name: `Open ${locations[index].title}`, exact: true });
          await pin.locator('.mm-marker-leader').waitFor({ state: 'hidden' });
        }
        await embedded.getByRole('button', { name: 'Fit All Locations' }).click();
        assert.deepEqual(await assertFit(embedded, 'iframe after zooming'), initial);
      }
      await page.unroute(shell);
    }
    const saved = await db.prepare('SELECT configuration FROM maps WHERE id = ?').bind(id).first();
    assert.deepEqual(JSON.parse(saved.configuration), configuration);
  } finally { await page.close(); }
});

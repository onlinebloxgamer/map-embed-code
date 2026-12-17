import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';

test('drawing page ships indexable content, valid metadata and working internal destinations', () => {
  const html = readFileSync('dist/draw-on-a-map/index.html', 'utf8');
  assert.match(html, /<title>Draw on a Map – Free Online Map Drawing Tool<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/map-embed-code.com\/draw-on-a-map\/"/);
  assert.match(html, /name="robots" content="index, follow"/);
  assert.match(html, /property="og:url" content="https:\/\/map-embed-code.com\/draw-on-a-map\/"/);
  assert.match(html, /name="twitter:card"/);
  assert.match(html, /How to Draw on a Map Online/);
  assert.ok(html.indexOf('id="drawing-editor"') < html.indexOf('How to Draw on a Map Online'));
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(([, body]) => JSON.parse(body));
  assert.ok(schemas.some(schema => schema['@type'] === 'WebApplication'));
  assert.ok(schemas.some(schema => schema['@type'] === 'BreadcrumbList'));
  assert.ok(!schemas.some(schema => schema.aggregateRating || schema['@type'] === 'FAQPage'));
  for (const [, href] of html.matchAll(/href="(\/[^"?#]*)/g)) {
    if (href.endsWith('/')) assert.ok(existsSync(`dist${href}index.html`), `Missing internal destination ${href}`);
  }
  const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
  assert.match(sitemap, /https:\/\/map-embed-code.com\/draw-on-a-map\//);
  assert.doesNotMatch(sitemap, /drawing-viewer|drawing-embed|\/drawing\//);
  assert.match(readFileSync('dist/index.html', 'utf8'), /href="\/draw-on-a-map\/"/);
  assert.doesNotMatch(readFileSync('dist/index.html', 'utf8'), /Editor\.astro[^"<]*\.js/);
});

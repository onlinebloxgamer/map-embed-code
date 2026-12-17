import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { drawingBrowser, tool, reveal } from './drawing-ui-helpers.mjs';
const dir=process.env.DRAWING_UI_LIVE==='1' ? 'docs/screenshots/drawing-redesign' : '.wrangler/drawing/ui';
test('floating editor panels, defaults, color, sliders, menus, keyboard and responsive layouts',async()=>{
 const env=await drawingBrowser({live:process.env.DRAWING_UI_LIVE==='1'});const {page}=env;
 const errors=[];page.on('pageerror',e=>errors.push(e.message));mkdirSync(dir,{recursive:true});
 try {
  await page.addInitScript(() => localStorage.setItem('draw.v1.keep','false'));
    await page.goto(env.url);await page.waitForFunction(()=>document.querySelector('#drawing-editor')?.dataset.styleReady==='true');
  await page.locator('#draw-query').fill('28.6139, 77.2090');await page.getByRole('button',{name:'Search',exact:true}).click();
  await page.waitForTimeout(1800);
  const shot=async name=>{
    await page.locator('#drawing-editor').scrollIntoViewIfNeeded();
    if(process.env.DRAWING_UI_LIVE==='1' && ['after-landscape','after-fullscreen'].includes(name)) {
      // Allow MapLibre to paint the resized WebGL canvas before capturing it.
      await page.waitForTimeout(2500);
    }
    await page.screenshot({path:`${dir}/${name}.png`});
  };
  assert.equal(await page.locator('.draw-panel:visible').count(),0);await shot('after-default');
  const camera=async()=>{
    await page.locator('.draw-download>summary').click(); await page.locator('.draw-download [data-export-format=json]').click();
    const pending=page.waitForEvent('download'); await page.locator('#draw-export-form button[type=submit]').click();
    const download=await pending; const project=JSON.parse(readFileSync(await download.path(),'utf8'));
    await page.locator('#draw-export-dialog form[method=dialog] button').click(); return JSON.stringify(project.viewport);
  };
  const before=await camera();await page.locator('#draw-layers-toggle').click();assert.equal(await page.locator('#draw-layers-panel').isVisible(),true);assert.equal(await camera(),before);
  await page.getByRole('button',{name:'Close layers',exact:true}).click();
  await tool(page,'polygon',{dismiss:false});assert.equal(await page.locator('#draw-panel-title').textContent(),'Polygon Style');await shot('after-polygon');
  const picker=page.locator('.draw-color').first();await picker.locator('summary').click();await picker.getByRole('button',{name:'Fill color (hex) #24693e',exact:true}).click();
  assert.equal(await page.locator('[name=fill]').inputValue(),'#24693e');await shot('after-color-picker');
  const slider=page.getByRole('slider',{name:'Fill opacity slider',exact:true});await slider.focus();await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('[name=fillOpacity]').inputValue(),'21');
  await page.locator('#draw-panel-close').click();
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Shapes');
  const canvas=page.locator('#draw-map canvas');
  for(const position of [{x:500,y:170},{x:850,y:170},{x:850,y:370},{x:500,y:170}])await canvas.click({position});
  await page.waitForFunction(()=>document.querySelectorAll('.draw-layer').length===1);
  assert.equal(await page.locator('[name=fill]').inputValue(),'#24693e');assert.equal(await page.locator('[name=fillOpacity]').inputValue(),'21');
  // One continuous gesture is one history step, and numeric/slider values stay in sync.
  const width=page.getByRole('slider',{name:'Stroke width slider',exact:true});await width.scrollIntoViewIfNeeded();const sliderBox=await width.boundingBox();
  await page.mouse.move(sliderBox.x+sliderBox.width*.1,sliderBox.y+sliderBox.height/2);await page.mouse.down();
  await page.mouse.move(sliderBox.x+sliderBox.width-1,sliderBox.y+sliderBox.height/2,{steps:12});await page.mouse.up();
  assert.equal(await page.locator('[name=strokeWidth]').inputValue(),'30');await page.locator('#draw-undo').click();
  await page.locator('#draw-layers-toggle').click();await page.getByRole('button',{name:'Polygon',exact:true}).last().click();
  assert.equal(await page.locator('[name=strokeWidth]').inputValue(),'3');
  await (await reveal(page,'[name=fill]')).fill('#zzzzzz');await page.locator('[name=fill]').press('Tab');assert.equal(await page.locator('[name=fill]').evaluate(el=>el.validity.valid),false);
  await page.locator('[name=fill]').fill('#24693e');await page.locator('[name=fill]').press('Tab');
  await tool(page,'line',{dismiss:false});await shot('after-line');await tool(page,'circle',{dismiss:false});await shot('after-circle');
  await page.locator('.draw-tool-group').filter({has:page.locator('[data-tool=circle]')}).locator(':scope>summary').click();await page.locator('#draw-radius-open').click();await page.locator('#draw-radius-pick').click();await canvas.click({position:{x:600,y:140}});assert.equal(await page.locator('#draw-settings-panel').isVisible(),true);assert.match(await page.locator('#draw-status').textContent(),/Radius center selected/);await shot('after-radius');
  await tool(page,'marker',{dismiss:false});await shot('after-marker');await tool(page,'text',{dismiss:false});await shot('after-text');
  await page.locator('#draw-layers-toggle').click();assert.equal(await page.locator('#draw-panel').isVisible(),false);await shot('after-layers');
  let downloads=0;page.on('download',()=>downloads++);await page.locator('.draw-download>summary').click();await shot('after-download');assert.equal(downloads,0);
  await page.locator('[data-export-format=png]').click();assert.equal(await page.locator('#draw-export-dialog').isVisible(),true);assert.equal(downloads,0);await page.locator('#draw-export-dialog form[method=dialog] button').click();
  await page.locator('[data-panel=draw-legend-panel]').click();await shot('after-legend');
  await page.locator('[aria-label="Close legend"]').click();
  await page.locator('.draw-map-menu>summary').focus();await page.keyboard.press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Save / share map');await page.keyboard.press('Escape');assert.equal(await page.locator('.draw-map-menu').evaluate(el=>el.open),false);
  await page.locator('#draw-fullscreen').click();await page.waitForTimeout(200);await shot('after-fullscreen');assert.equal(await page.locator('#draw-fullscreen').getAttribute('aria-pressed'),'true');await page.locator('#draw-fullscreen').click();
  for(const w of [360,390,768,1024,1366,1440,1920]) {
    await page.setViewportSize({width:w,height:900});await tool(page,'pan');await page.waitForTimeout(150);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${w}`);
    for(const selector of ['#draw-query','#draw-undo','#draw-redo','.draw-download>summary','.draw-map-menu>summary'])assert.ok(await page.locator(selector).isVisible(),`${selector} at ${w}`);
    await shot(`after-${w}`);
  }
  await page.setViewportSize({width:390,height:844});await tool(page,'marker',{dismiss:false});await shot('after-mobile-properties');
  const bounds=await page.locator('#draw-panel').boundingBox(),map=await page.locator('#draw-workspace').boundingBox();assert.ok(bounds.y>=map.y && bounds.y+bounds.height<=map.y+map.height);
  await tool(page,'polygon',{dismiss:false});assert.equal(await page.locator('#draw-panel-title').textContent(),'Polygon Style');
  await page.locator('#draw-panel-close').click();assert.equal(await page.locator('#draw-panel').isVisible(),false);
  await page.setViewportSize({width:844,height:390});await page.locator('#draw-fullscreen').click();await shot('after-landscape');const legendBox=await page.locator('.draw-bottom-right').boundingBox(),navBox=await page.locator('.draw-navigation').boundingBox();assert.ok(legendBox.x+legendBox.width<=navBox.x);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('#draw-fullscreen').click();
  await page.setViewportSize({width:1440,height:1000});await tool(page,'pan');
  await page.locator('#draw-layers-toggle').click();await page.locator('.draw-layer-menu>summary').click();await page.locator('.draw-layer-menu').getByRole('button',{name:'Duplicate',exact:true}).click();
  assert.equal(await page.locator('.draw-layer').count(),2);await page.locator('#draw-undo').click();assert.equal(await page.locator('.draw-layer').count(),1);
  assert.deepEqual(errors,[]);
  writeFileSync(`${dir}/verification.json`,JSON.stringify({viewports:[360,390,768,1024,1366,1440,1920],errors,basemap:process.env.DRAWING_UI_LIVE==='1'?'live OpenFreeMap':'deterministic blank fixture'},null,2));
 }finally{await env.close();}
});

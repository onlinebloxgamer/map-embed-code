import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync,readFileSync } from 'node:fs';
import { drawingBrowser,tool } from './drawing-ui-helpers.mjs';
import { distance } from '@turf/distance';

const live=process.env.DRAWING_INTERACTIONS==='1';
const dir=live?'docs/screenshots/drawing-interactions':'.wrangler/drawing/interactions';
test('connected drawing, live geometry, circle alignment and handle transactions',async()=>{
 const env=await drawingBrowser({live,width:1280,height:900});
 const {page:p}=env,errors=[];p.on('pageerror',e=>errors.push(e.message));
 mkdirSync(dir,{recursive:true});
 const $=s=>p.locator(s),canvas=$('#draw-map .maplibregl-canvas');
 const click=(x,y)=>canvas.click({position:{x,y}});
 const move=async(x,y)=>{await canvas.hover({position:{x,y}});await p.waitForTimeout(90);};
 const shot=async name=>{if(live)await $('#draw-workspace').screenshot({path:dir+'/'+name+'.jpg',quality:85});};
 const snapshot=async()=>{
   await $('.draw-download>summary').click();await $('.draw-download [data-export-format=json]').click();
   const result=p.waitForEvent('download');await $('#draw-export-form button[type=submit]').click();
   const json=JSON.parse(readFileSync(await (await result).path(),'utf8'));
   await $('#draw-export-dialog form[method=dialog] button').click();return json.features;
 };
 const snap=async kind=>{await p.waitForFunction(k=>{const t=document.querySelector('#snap-tag');return !t.hidden&&t.textContent===k;},kind,{timeout:3000});};
 try{
   await p.goto(env.url);await p.waitForSelector('[data-style-ready=true]');
   await $('#draw-query').fill('28.6139, 77.2090');await $('#draw-query').press('Enter');
   await $('#draw-map').scrollIntoViewIfNeeded();
   if(live)await p.waitForTimeout(3200);
   await tool(p,'line',{dismiss:false});
   await $('[name=labelTotal]').check();await $('[name=fixedWidth]').uncheck();
   await $('#draw-panel-close').click();await click(420,170);await move(600,170);
   assert.match(await $('#live-size').innerText(),/Total.*km/);await shot('line-distance');
   await click(600,170);await move(605,171);await snap('Endpoint');await shot('endpoint');
   await click(605,171);await click(600,300);await click(604,301);await click(790,300);
   const lines=await snapshot();assert.equal(lines.length,3);
   assert.equal(await $('#draw-map').getAttribute('data-mode'),'line');
   assert.deepEqual(lines[0].geometry.coordinates[1],lines[1].geometry.coordinates[0]);
   assert.deepEqual(lines[0].properties.labels,['Total']);assert.equal(lines[0].properties.scaleZoom,13);
   await shot('three-lines');await shot('measurement-labels');
   await move(462,174);await snap('Edge');await shot('edge');
   await tool(p,'marker');await click(462,174);
   const marker=(await snapshot()).at(-1);assert.ok(Math.abs(marker.geometry.coordinates[1]-lines[0].geometry.coordinates[0][1])<1e-7);
   await tool(p,'polygon');await click(760,175);await click(900,180);await move(870,255);
   assert.match(await $('#live-size').innerText(),/Perimeter.*Area/);await shot('polygon');
   await click(870,255);await click(760,175);await move(762,178);await snap('Vertex');await shot('vertex');
   await tool(p,'circle');await click(440,400);await move(510,400);
   assert.match(await $('#live-size').innerText(),/Radius.*Circumference.*Area/);await shot('circle-center');await shot('circle-card');
   await click(510,400);await move(443,402);await snap('Center');await shot('center-snap');await click(443,402);await click(474,400);
   await shot('concentric');const circles=await snapshot(),a=circles.at(-2),b=circles.at(-1);
   assert.deepEqual(a.properties.center,b.properties.center);assert.notEqual(a.properties.radiusMeters,b.properties.radiusMeters);
   await $('#draw-reopen').click();await $('#draw-preferences summary').click();await $('[data-snap=Tangent]').check();await $('#draw-panel-close').click();
   await click(610,400);await move(514,400);await snap('Tangent');await shot('tangency');await click(514,400);
   const tangent=(await snapshot()).at(-1);
   assert.ok(Math.abs(distance(a.properties.center,tangent.properties.center,{units:'meters'})-a.properties.radiusMeters-tangent.properties.radiusMeters)<.001);
   await click(750,400);await click(835,400);await shot('overlap');
   await tool(p,'line');await move(441,332);await snap('Boundary');await click(441,332);await click(300,310);
   const boundary=(await snapshot()).at(-1).geometry.coordinates[0];
   assert.ok(Math.abs(distance(a.properties.center,boundary,{units:'meters'})-a.properties.radiusMeters)<.001);
   await tool(p,'select');await click(750,400);await $('#draw-panel-close').click();await shot('handles');
   const grip=$('[data-handle=radius]').first();const box=await grip.boundingBox();
   const before=(await snapshot()).find(f=>f.properties.kind==='circle'&&f.properties.center[0]>tangent.properties.center[0]);
   await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2,box.y-34,{steps:8});await p.mouse.up();
   const resized=(await snapshot()).find(f=>f.id===before.id);
   assert.notEqual(resized.properties.radiusMeters,before.properties.radiusMeters);assert.deepEqual(resized.properties.center,before.properties.center);
   await $('#radius-quick').click();await shot('exact-radius');await $('#radius-edit input').fill('1.25');await $('#radius-edit button[type=submit]').click();
   const radius=async()=> (await snapshot()).find(f=>f.id===before.id).properties.radiusMeters;
   assert.equal(await radius(),1250);await $('#draw-undo').click();assert.equal(await radius(),resized.properties.radiusMeters);await $('#draw-redo').click();assert.equal(await radius(),1250);
   await tool(p,'line');await shot('style');await click(350,250);await p.keyboard.press('Escape');
   assert.equal(await $('#draw-map').getAttribute('data-mode'),'line');
   await tool(p,'polyline');await click(340,210);await click(455,235);await move(510,250);
   assert.match(await $('#live-size').innerText(),/Segment.*Total/);await click(510,250);await click(510,250);
   const route=(await snapshot()).at(-1);assert.equal(route.properties.kind,'polyline');
   await $('#draw-layers-toggle').click();await $('button[data-feature-id="'+route.id+'"]').click();
   await $('#extend-line').click();await click(680,270);await click(680,270);
   const extended=(await snapshot()).at(-1);assert.equal(extended.id,route.id);
   assert.equal(extended.geometry.coordinates.length,route.geometry.coordinates.length+1);
   await tool(p,'line',{dismiss:false});await $('[data-snap=Smart]').uncheck();await $('#draw-panel-close').click();
   await click(605,171);await click(700,130);
   assert.notDeepEqual((await snapshot()).at(-1).geometry.coordinates[0],lines[0].geometry.coordinates[1]);
   await $('#draw-reopen').click();await $('[data-snap=Continue]').check();await $('#draw-panel-close').click();
   await click(780,135);const continued=await snapshot();
   assert.deepEqual(continued.at(-1).geometry.coordinates[0],continued.at(-2).geometry.coordinates[1]);
   await $('#draw-reopen').click();await $('[data-snap=Continue]').uncheck();await $('[data-snap=Smart]').check();await $('#draw-panel-close').click();
   await p.getByRole('button',{name:'Zoom in',exact:true}).click();await p.waitForTimeout(800);
   await click(325,225);await click(445,225);await click(449,226);await click(465,270);
   const zoomed=await snapshot();
   assert.deepEqual(zoomed.at(-2).geometry.coordinates[1],zoomed.at(-1).geometry.coordinates[0]);
   for(const kind of ['marker','rectangle','arrow','polygon','freehand','highlighter']){
     await tool(p,kind);
     const count=await $('.draw-layer').count();
     for(const y of [360,455]){
       await click(325,y);
       if(kind!=='marker'){
         if(kind==='freehand'||kind==='highlighter'){
           const box=await canvas.boundingBox();
           await p.mouse.move(box.x+465,box.y+y+35,{steps:10});
         }
         await click(465,y+35);
         if(kind==='polygon'){await click(460,y-20);await click(325,y);}
       }
     }
     await p.waitForFunction(n=>document.querySelectorAll('.draw-layer').length===n+2,count,{timeout:5000}).catch(e=>{throw new Error(kind+' failed repeated drawing',{cause:e});});
     assert.equal(await $('#draw-map').getAttribute('data-mode'),kind);
   }
   assert.deepEqual(errors,[]);
 }catch(e){console.log(errors,await $('#draw-status').textContent(),await $('#snap-tag').textContent());await p.screenshot({path:dir+'/failure.png'});throw e;}
 finally{await env.close();}
});

test('touch snapping, repeated drawing, pinch navigation and circle handles',async()=>{
 const env=await drawingBrowser({live,width:390,height:844,touch:true}),p=env.page;
 const $=s=>p.locator(s),canvas=$('#draw-map .maplibregl-canvas');
 const tap=async(x,y)=>{await canvas.tap({position:{x,y}});await p.waitForTimeout(100);};
 try{
   await p.goto(env.url);await p.waitForSelector('[data-style-ready=true]');
   await $('#draw-query').fill('28.6139, 77.2090');await $('#draw-query').press('Enter');
   await tool(p,'line');await tap(80,165);await tap(210,165);await tap(225,166);await tap(210,240);
   assert.equal(await $('.draw-layer').count(),2);
   await $('#draw-layers-toggle').tap();await $('button[data-feature-id]').first().tap();
   const first=JSON.parse(await $('[name=coordinates]').inputValue())[0];
   await $('#draw-panel-close').tap();await $('#draw-layers-toggle').tap();await $('button[data-feature-id]').last().tap();
   assert.deepEqual(JSON.parse(await $('[name=coordinates]').inputValue())[1],first);
   await $('#draw-panel-close').tap();await tool(p,'circle');
   await tap(130,285);await tap(190,285);assert.equal(await $('.draw-layer').count(),3);
   assert.ok(await $('#live-size').isVisible());
   if(live)await $('#draw-workspace').screenshot({path:dir+'/mobile.jpg'});
   await tool(p,'select');await tap(130,285);await $('#draw-panel-close').tap();
   const box=await $('[data-handle=radius]').first().boundingBox();assert.ok(box.width>=40);
   const client=await p.context().newCDPSession(p);
   const send=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
   const finger=(x,y,id=0)=>({x,y,id});
   await send('touchStart',[finger(box.x+22,box.y+22)]);
   for(let i=1;i<=6;i++)await send('touchMove',[finger(box.x+22,box.y+22-i*5)]);
   await send('touchEnd',[]);
   await p.waitForFunction(y=>document.querySelector('[data-handle=radius]').getBoundingClientRect().y<y-10,box.y,{timeout:5000});
   await tool(p,'line');const bounds=await canvas.boundingBox();
   const pinch=n=>[finger(bounds.x+145-n,bounds.y+200),finger(bounds.x+210+n,bounds.y+200,1)];
   await send('touchStart',pinch(0));for(let i=1;i<=8;i++)await send('touchMove',pinch(i*6));await send('touchEnd',[]);
   await p.waitForTimeout(500);
   assert.equal(await $('.draw-layer').count(),3);assert.equal(await $('#draw-map').getAttribute('data-mode'),'line');
   assert.notEqual(await $('#drawing-editor').getAttribute('data-unfinished'),'true');
 }finally{await env.close();}
});

test('vertex connections and center drags preserve source geometry and circle identity',async()=>{
 const env=await drawingBrowser({width:1280,height:900}),p=env.page;
 const canvas=p.locator('#draw-map .maplibregl-canvas');
 const click=(x,y)=>canvas.click({position:{x,y}});
 const backup=async()=>{
   await p.locator('.draw-download>summary').click();
   await p.locator('.draw-download [data-export-format=json]').click();
   const download=p.waitForEvent('download');
   await p.locator('#draw-export-form button[type=submit]').click();
   const data=JSON.parse(readFileSync(await (await download).path(),'utf8'));
   await p.locator('#draw-export-dialog form[method=dialog] button').click();
   return data.features;
 };
 try{
   await p.goto(env.url);await p.waitForSelector('[data-style-ready=true]');
   await p.locator('#draw-query').fill('28.6139, 77.2090');await p.locator('#draw-query').press('Enter');
   await tool(p,'polygon');
   await click(360,200);await click(475,200);await click(410,300);await click(360,200);
   await tool(p,'line');await click(478,202);await click(580,240);
   await tool(p,'circle');await click(730,355);await click(805,355);
   const [polygon,line,circle]=await backup();
   assert.deepEqual(line.geometry.coordinates[0],polygon.geometry.coordinates[0][1]);
   await tool(p,'select');await click(730,355);await p.locator('#draw-panel-close').click();
   const box=await p.locator('[data-handle=center]').boundingBox();
   const x=box.x+box.width/2,y=box.y+box.height/2;
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+55,y+30,{steps:6});await p.mouse.up();
   const moved=await backup();
   assert.deepEqual(moved.slice(0,2),[polygon,line]);
   assert.equal(moved[2].id,circle.id);
   assert.notDeepEqual(moved[2].properties.center,circle.properties.center);
   assert.equal(moved[2].properties.radiusMeters,circle.properties.radiusMeters);
   await p.locator('#draw-undo').click();assert.deepEqual((await backup())[2],circle);
 }finally{await env.close();}
});

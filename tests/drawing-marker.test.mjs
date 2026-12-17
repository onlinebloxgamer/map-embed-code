import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {drawingBrowser,tool} from './drawing-ui-helpers.mjs';
const live=process.env.DRAWING_PINS==='1';
const dir=live?'docs/screenshots/drawing-markers':'.wrangler/pins';
mkdirSync(dir,{recursive:true});
async function setup(t,mobile=false){
 const env=await drawingBrowser({live,width:mobile?390:1366,height:mobile?844:960,touch:mobile}),p=env.page;
 t.after(async()=>{if(!t.passed)await p.screenshot({path:'.wrangler/'+(mobile?'phone':'pin')+'-failure.jpg'}).catch(()=>{});await env.close();});
 const $=s=>p.locator(s),canvas=$('#draw-map .maplibregl-canvas'),errors=[];
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
 await p.goto(env.url);await p.waitForSelector('[data-style-ready=true]');
 await $('#draw-query').fill('28.6139, 77.2090');await $('#draw-query').press('Enter');
 await $('#draw-map').scrollIntoViewIfNeeded();
 if(live){await p.waitForTimeout(4000);await p.waitForLoadState('networkidle',{timeout:18000}).catch(()=>{});}
 const click=(x,y)=>canvas[mobile?'tap':'click']({position:{x,y}});
 const shot=async(name,dialog=false)=>{
  if(!live)return;
  await p.waitForTimeout(250);
  await (dialog?p:$('#draw-workspace')).screenshot({path:dir+'/'+name+'.jpg',quality:88});
 };
 const exportFile=async(format='json')=>{
  await $('.draw-download>summary').click();await $('.draw-download [data-export-format='+format+']').click();
  const event=p.waitForEvent('download',{timeout:90000});
  await $('#draw-export-form button[type=submit]').click();
  const download=await event;
  const data=readFileSync(await download.path());
  if(live&&format!=='json')await download.saveAs(dir+'/map.'+format);
  await $('#draw-export-dialog form[method=dialog] button').click();
  return format==='json'?JSON.parse(data):data;
 };
 return {p,$,canvas,click,shot,exportFile,errors};
}

test('tip anchor, searchable symbols, labels, numbering, snapped coordinates and rotated exports',async t=>{
 const {p,$,canvas,click,shot,exportFile,errors}=await setup(t);
 await tool(p,'marker',{dismiss:false});await click(420,300);
 const pin=$('.draw-map-label[data-presentation=classic]');
 const box=await pin.boundingBox(),map=await canvas.boundingBox();
 assert.ok(box&&Math.abs(box.x+box.width/2-map.x-420)<1.1&&Math.abs(box.y+box.height-map.y-300)<1.1,JSON.stringify({box,map}));
 await shot('classic');
 const memory=()=>p.evaluate(()=>performance.memory?.usedJSHeapSize??null);
 const initial=await memory();
 const choose=async()=>{await $('.choose-symbol').click();await $('.icon-browser').waitFor();};
 const opened=Date.now();await choose();await shot('library',true);
 console.log('Picker elapsed ms and JS heap before/after',Date.now()-opened,initial,await memory());
 await $('.icon-browser nav').getByText('Transportation',{exact:true}).click();
 await $('.icon-browser input').fill('bike');await $('[data-icon=bicycle]').waitFor();await shot('category',true);
 await $('.icon-browser nav').getByText('All',{exact:true}).click();
 await $('.icon-browser input').fill('medical');await shot('search',true);
 await $('[data-icon=hospital] + button').first().click();await $('[data-icon=hospital]').first().click();
 await $('[name=pin-caption]').fill('Clinic');await $('[name=pin-caption]').blur();
 await $('[name=size]').fill('52');await $('[name=size]').blur();
 await click(540,300);await shot('style');
 await choose();await shot('recent',true);await $('.icon-browser nav').getByText('Favorites',{exact:true}).click();
 await $('[data-icon=hospital]').waitFor();await shot('favorites',true);await p.keyboard.press('Escape');
 assert.ok(await $('.choose-symbol').evaluate(b=>document.activeElement===b));
 await $('[name=pin-caption]').fill('');await $('[name=pin-caption]').blur();
 const type=async name=>{await $('[name=pin-type]').selectOption(name);};
 await type('number');await $('[name=pin-value]').fill('19');await $('[name=pin-value]').blur();
 await click(660,300);await click(755,300);await type('letter');await click(850,300);
 await type('standalone');await click(950,300);
 await choose();await $('.icon-browser input').fill('India');await $('[data-icon=taj-mahal]').first().click();await click(1060,300);
 await choose();await $('.icon-browser input').fill('India');await $('[data-icon=flag-in]').first().click();await click(1150,300);
 await $('#draw-panel-close').click();await shot('presentations');
 const saved=await exportFile();
 assert.deepEqual(saved.features.map(f=>f.properties.pin.type),['classic','symbol','number','number','letter','standalone','landmark','flag']);
 assert.deepEqual(saved.features.slice(2,4).map(f=>f.properties.pin.value),[19,20]);
 assert.equal(saved.features[1].properties.size,52);assert.equal(saved.features[1].properties.pin.caption,'Clinic');
 await tool(p,'line');await click(424,301);await click(630,460);
 const snapped=await exportFile();assert.deepEqual(snapped.features.at(-1).geometry.coordinates[0],saved.features[0].geometry.coordinates);
 await tool(p,'select');await click(550,404);
 const angle=async n=>{await $('#object-angle').fill(String(n));await $('#object-angle').press('Enter');};
 await angle(30);await shot('line');await $('#draw-panel-close').click();
 await $('.draw-map-label[data-presentation=standalone]').click();await angle(45);await $('#draw-panel-close').click();await shot('symbol');
 await $('.draw-map-label[data-presentation=symbol]').click();await choose();
 await $('.icon-browser input').fill('pharmacy');await $('[data-icon=pharmacy]').first().click();
 await $('#draw-panel-close').click();await $('#draw-undo').click();await $('#draw-redo').click();
 const after=await exportFile();assert.equal(after.features[1].properties.pin.id,'pharmacy');assert.equal(after.features[5].properties.rotation,45);
 assert.equal(after.features.at(-1).properties.rotation,30);
 await tool(p,'text');await click(540,530);await tool(p,'select');await $('.draw-map-label').last().click();await angle(330);await $('#draw-panel-close').click();await shot('text');
 await tool(p,'arrow');await click(830,490);await click(1020,490);await tool(p,'select');await click(910,490);await angle(320);await $('#draw-panel-close').click();await shot('arrow');
 await tool(p,'select');await $('.draw-map-label[data-presentation=letter]').click();await $('#draw-panel-close').click();
 const moving=await $('.draw-map-label[data-presentation=letter]').boundingBox();
 await p.mouse.move(moving.x+moving.width/2,moving.y+moving.height/2);await p.mouse.down();await p.mouse.move(moving.x+12,moving.y+115,{steps:6});await p.mouse.up();await shot('marker-moved');
 const shifted=await exportFile();assert.equal(shifted.features[4].id,saved.features[4].id);assert.notDeepEqual(shifted.features[4].geometry,saved.features[4].geometry);assert.deepEqual(shifted.features[4].properties,saved.features[4].properties);
 await tool(p,'pan');
 assert.ok((await exportFile('png')).length>10000);
 assert.equal((await exportFile('pdf')).subarray(0,4).toString(),'%PDF');
 await p.reload();await p.waitForSelector('[data-style-ready=true]');await $('.draw-map-label[data-presentation=landmark]').waitFor();
 const restored=await exportFile();assert.deepEqual(restored.features[1],after.features[1]);
 assert.ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('draw.icons.favorites')).includes('hospital')&&JSON.parse(localStorage.getItem('draw.icons.recent')).includes('pharmacy')));
 assert.deepEqual(restored.features[8],after.features[8]);assert.deepEqual(errors,[]);
});

test('rotation grip, snap, exact angle, cancellation, history and local resize',async t=>{
 const {p,$,click,shot,exportFile,errors}=await setup(t);
 await tool(p,'polygon');for(const pt of [[430,240],[690,240],[620,450],[430,240]])await click(...pt);
 await tool(p,'select');await click(565,320);await $('#angle-snap').check();await $('#draw-panel-close').click();
 const a=await exportFile();await shot('unrotated');
 async function turn(deg,cancel=false){
   const handle=await $('[data-transform=rotate]').boundingBox(),center=await $('.transform-layer circle').boundingBox();
   const x=handle.x+handle.width/2,y=handle.y+handle.height/2,cx=center.x+center.width/2,cy=center.y+center.height/2;
   const d=deg*Math.PI/180;
   await p.mouse.move(x,y);await p.mouse.down();
   await p.mouse.move(cx+(x-cx)*Math.cos(d)-(y-cy)*Math.sin(d),cy+(x-cx)*Math.sin(d)+(y-cy)*Math.cos(d),{steps:9});
   await p.waitForTimeout(180);
   if(cancel)await p.keyboard.press('Escape');else{await shot('angle-snap');assert.match(await $('.transform-layer output').textContent(),/Snapped 45/);}
   await p.mouse.up();
 }
 await turn(44);const b=await exportFile();
 assert.equal(b.features.length,1);assert.equal(b.features[0].properties.rotation,45);
 assert.equal(b.features[0].id,a.features[0].id);assert.notDeepEqual(b.features[0].geometry,a.features[0].geometry);
 assert.equal(b.viewport.bearing,a.viewport.bearing);
 await turn(-25,true);assert.deepEqual((await exportFile()).features,b.features);
 await $('#draw-undo').click();assert.deepEqual((await exportFile()).features,a.features);
 await $('#draw-redo').click();assert.deepEqual((await exportFile()).features,b.features);
 await $('#draw-reopen').click();
 for(const n of [30,90,359.5]){
   await $('#object-angle').fill(String(n));await $('#object-angle').press('Enter');
   await shot('polygon-'+n);assert.equal((await exportFile()).features[0].properties.rotation,n);
 }
 await $('#draw-panel-close').click();await tool(p,'rectangle');await click(820,250);await click(1070,420);
 await tool(p,'select');await click(905,350);await $('#object-angle').fill('30');await $('#object-angle').press('Enter');await $('#draw-panel-close').click();
 const r=await $('[data-transform=corner2]').boundingBox();await p.mouse.move(r.x+13,r.y+13);await p.mouse.down();await p.mouse.move(r.x+70,r.y+64,{steps:5});await p.mouse.up();
 await shot('rotated-rectangle');const rect=(await exportFile()).features[1];assert.equal(rect.properties.kind,'rectangle');assert.equal(rect.properties.rotation,30);
 assert.deepEqual(errors,[]);
});

test('mobile picker and exact object rotation',async t=>{
 const {p,$,click,shot}=await setup(t,true);
 await tool(p,'marker',{dismiss:false});await $('.choose-symbol').tap();
 await $('.icon-browser input').fill('bike');await shot('mobile-picker',true);
 await $('[data-icon=bicycle]').first().tap();await $('#draw-panel-close').tap();await click(160,225);
 await $('.draw-map-label[data-presentation=symbol]').waitFor();
 await tool(p,'rectangle');await click(70,145);await click(235,330);await tool(p,'select');await click(120,265);
 await $('#object-angle').fill('45');await $('#object-angle').blur();await shot('mobile-angle');await $('#draw-panel-close').tap();
 assert.equal(await $('#object-angle').inputValue(),'45');await shot('mobile-rotation');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('customized marker scenes keep all IDs and anchors after camera changes', {skip:process.env.DRAWING_PROFILE!=='1'},async t=>{
 const {p,$}=await setup(t);
 const editorUrl=p.url();
 await p.route('**/__seed',route=>route.fulfill({contentType:'text/html',body:'<title>Local draft fixture</title>'}));
 for(const n of [10,50,100,200]){
  // Seed the next fixture on a same-origin page without the previous editor's autosave.
  await p.goto(new URL('/__seed',editorUrl).href);
  await p.evaluate(async count=>{
   const db=await new Promise(resolve=>{const r=indexedDB.open('map-embed-drawing');r.onsuccess=()=>resolve(r.result);});
   const project={format:'map-embed-drawing',version:1,viewport:{center:[77,28],zoom:12,bearing:0,pitch:0},
     features:Array.from({length:count},(_,i)=>({id:'marker-'+i,type:'Feature',geometry:{type:'Point',coordinates:[77+((i%20)-10)*.007,28+(Math.floor(i/20)-5)*.007]},
        properties:{kind:'marker',size:32,pin:{type:'symbol',id:i%2?'hospital':'bicycle'}}}))};
   await new Promise(resolve=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({project},'current');tx.oncomplete=resolve;});db.close();
  },n);
  const start=Date.now();await p.goto(editorUrl);
  await p.waitForFunction(n=>document.querySelectorAll('.draw-map-label img[src]').length===n,n);
  await p.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('.draw-map-label img'),i=>i.decode())));
  const load=Date.now()-start;
  await p.waitForSelector('[data-style-ready=true]');
  const initial=await $('.draw-map-label').evaluateAll(nodes=>nodes.map(n=>n.dataset.objectId));
  await p.getByRole('button',{name:'Zoom in',exact:true}).click();await p.waitForTimeout(700);
  assert.deepEqual(await $('.draw-map-label').evaluateAll(nodes=>nodes.map(n=>n.dataset.objectId)),initial);
  await p.waitForFunction(()=>document.querySelector('#draw-local-status').textContent==='Saved in this browser.');
  const snapshot=await p.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('map-embed-drawing');r.onsuccess=()=>resolve(r.result);});
    const d=await new Promise(resolve=>{const r=db.transaction('drafts').objectStore('drafts').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return d.project;
  });
  assert.ok(snapshot.viewport.zoom>12);
  assert.deepEqual(snapshot.features.map(f=>f.geometry.coordinates),Array.from({length:n},(_,i)=>[77+((i%20)-10)*.007,28+(Math.floor(i/20)-5)*.007]));
  console.log('Profile',n,load,'ms reload to decoded markers',await p.evaluate(()=>performance.memory?.usedJSHeapSize??null),'heap bytes');
 }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { drawingBrowser,tool } from './drawing-ui-helpers.mjs';

const live=process.env.DRAWING_SHAPES==='1';
const dir=live?'docs/screenshots/shape-editing':'.wrangler/shape-editing';
mkdirSync(dir,{recursive:true});

async function scene(t,touch=false){
 const env=await drawingBrowser({live,width:touch?390:1280,height:touch?844:900,touch});
 t.after(()=>env.close());
 const p=env.page,$=s=>p.locator(s),canvas=$('#draw-map .maplibregl-canvas');
 p.on('pageerror',e=>console.error(e.message));
 await p.goto(env.url);await p.waitForSelector('[data-style-ready=true]');
 await $('#draw-query').fill('28.6139, 77.2090');await $('#draw-query').press('Enter');
 await $('#draw-map').scrollIntoViewIfNeeded();
 if(live){
   await p.waitForTimeout(3000);
   await p.waitForLoadState('networkidle',{timeout:18000}).catch(()=>{});
   await p.waitForTimeout(1300);
 }
 const shot=async name=>{if(live)await $('#draw-workspace').screenshot({path:dir+'/'+name+'.jpg',quality:85});};
 const click=async(x,y)=>{await canvas[touch?'tap':'click']({position:{x,y}});};
 const read=async()=>p.evaluate(()=>({
   id:document.querySelector('#draw-property-fields').dataset.featureId,
   coords:JSON.parse(document.querySelector('#draw-properties [name=coordinates]').value),
   count:document.querySelectorAll('.draw-layer').length
 }));
 const drag=async(x,y,dx,dy,name,cancel=false)=>{
   const b=await canvas.boundingBox();
   await p.mouse.move(b.x+x,b.y+y);await p.mouse.down();
   await p.mouse.move(b.x+x+dx,b.y+y+dy,{steps:7});await p.waitForTimeout(130);
   if(name)await shot(name);
   if(cancel)await p.keyboard.press('Escape');
   await p.mouse.up();
 };
 const select=async(x,y)=>{await tool(p,'select');await click(x,y);assert.ok(await $('#draw-panel-close').isVisible(),await $('#draw-status').textContent()+' '+await $('.draw-layer').count());await $('#draw-panel-close').click();};
 return {p,$,click,read,drag,select,shot,canvas};
}

test('selection, translation, vertex edit, insertion, deletion and history stay on one polygon',async t=>{
 const {p,$,click,read,drag,select,shot}=await scene(t);
 await tool(p,'polygon');
 for(const a of [[400,190],[650,190],[550,390],[400,190]])await click(...a);
 await select(520,240);await shot('selected');
 const a=await read();assert.equal(a.count,1);assert.equal(await $('[data-handle=vertex]').count(),0);
 await drag(520,245,60,30,'moving');const b=await read();
 assert.equal(b.id,a.id);assert.equal(b.count,1);assert.equal(b.coords[0].length,4);
 for(let i=0;i<4;i++)assert.notDeepEqual(a.coords[0][i],b.coords[0][i]);
 const history=async(before,after)=>{
   await $('#draw-undo').click();assert.deepEqual(await read(),before);
   await $('#draw-redo').click();assert.deepEqual(await read(),after);
 };
 await history(a,b);
 await drag(575,265,50,20,null,true);assert.deepEqual(await read(),b);
 await $('#edit-shape').click();await shot('editing');
 assert.equal(await $('[data-handle=vertex]').count(),3);
 await drag(460,220,-30,25,'vertex');const c=await read();
 assert.equal(c.id,a.id);assert.notDeepEqual(c.coords[0][0],b.coords[0][0]);
 assert.deepEqual(c.coords[0].slice(1,3),b.coords[0].slice(1,3));
 assert.deepEqual(c.coords[0][0],c.coords[0].at(-1));await history(b,c);
 await drag(570,232,10,-60,'insertion');const d=await read();
 assert.equal(d.id,a.id);assert.equal(d.count,1);assert.equal(d.coords[0].length,5);
 await history(c,d);
 await $('[data-handle=vertex]').nth(1).click();await $('#vertex-delete').click();
 assert.deepEqual(await read(),c);
 await $('[data-handle=vertex]').first().click();await $('#vertex-delete').click();assert.deepEqual(await read(),c);
 await $('#shape-done').click();await $('#edit-shape').click();await p.keyboard.press('Escape');
 assert.equal(await $('#edit-shape').isVisible(),true);assert.deepEqual(await read(),c);
 await click(920,395);assert.equal(await $('#draw-quick').isVisible(),false);
 await tool(p,'polygon');
 for(const x of [760,940])for(const a of [[x,250],[x+125,250],[x+45,365],[x,250]])await click(...a);
 assert.equal(await $('.draw-layer').count(),3);
 await tool(p,'select');await click(700,480);await click(950,490);
 assert.equal(await $('.draw-layer').count(),3);
});

test('rectangle side and corner, overlapping lock, circle center and circumference',async t=>{
 const {p,$,click,read,drag,select,shot}=await scene(t);
 await tool(p,'rectangle');await click(380,180);await click(650,380);await select(470,245);
 const a=await read();await $('#edit-shape').click();await drag(650,380,45,50,'rectangle');
 const b=await read();assert.equal(b.id,a.id);assert.equal(b.count,1);
 assert.notDeepEqual(b.coords,a.coords);assert.equal(b.coords[0][1][0],b.coords[0][2][0]);
 assert.equal(b.coords[0][2][1],b.coords[0][3][1]);
 await drag(538,180,0,-40);const c=await read();assert.notDeepEqual(c.coords,b.coords);
 assert.equal(c.coords[0][0][1],c.coords[0][1][1]);
 await $('#shape-done').click();
 await tool(p,'circle');await click(585,300);await click(670,300);
 await select(570,275);const circle=await read();assert.notEqual(circle.id,a.id);
 await drag(585,300,115,20,'circle-move');const moved=await read();
 assert.equal(moved.id,circle.id);assert.notDeepEqual(moved.coords,circle.coords);
 await drag(785,320,45,0,'circle-resize');assert.deepEqual(await read(),moved);
 await $('#draw-layers-toggle').click();await $('.draw-layer').first().locator('[data-layer-action=lock]').click();
 await tool(p,'select');await click(655,299);await $('#draw-panel-close').click();
 assert.equal((await read()).id,circle.id);
 assert.equal(await $('[data-handle=radius]').count(),0);
 await drag(655,299,40,10);assert.deepEqual(await read(),moved);
 await shot('locked');
});

test('mobile vertex drag uses a single touch transaction',async t=>{
 const {p,$,click,select,shot,read}=await scene(t,true);
 await tool(p,'polygon');for(const a of [[80,140],[250,140],[170,320],[80,140]])await click(...a);
 await select(155,195);await $('#edit-shape').tap();await shot('mobile');
 const a=await read(),box=await $('[data-handle=vertex]').first().boundingBox();assert.ok(box.width>=44);
 const client=await p.context().newCDPSession(p);
 const send=(type,i)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:i==null?[]:[{x:box.x+22+i,y:box.y+22+i,id:0}]});
 await send('touchStart',0);for(let i=1;i<=6;i++)await send('touchMove',i*5);await send('touchEnd');
 const b=await read();assert.equal(a.id,b.id);assert.equal(b.count,1);assert.notDeepEqual(a.coords,b.coords);
 await $('#shape-done').tap();
});

test('line and arrow bodies move independently of endpoints, marker and text remain draggable',async t=>{
 const {p,$,click,read,drag,select}=await scene(t);
 for(const [kind,y] of [['line',180],['arrow',350]]){
   await tool(p,kind);await click(420,y);await click(700,y);
   await select(545,y+4);const before=await read();
   await drag(550,y,60,40);const after=await read();
   assert.equal(after.id,before.id);assert.equal(after.count,before.count);
   for(let i=0;i<2;i++)assert.notDeepEqual(after.coords[i],before.coords[i]);
   await $('#edit-shape').click();await drag(480,y+40,-40,30);
   const changed=await read();assert.equal(changed.id,before.id);assert.equal(changed.coords.length,2);
   assert.notDeepEqual(changed.coords[0],after.coords[0]);assert.deepEqual(changed.coords[1],after.coords[1]);
   await $('#shape-done').click();
 }
 for(const [kind,x] of [['marker',800],['text',950]]){
   await tool(p,kind);await click(x,300);await tool(p,'select');
   await $('.draw-map-label').last().click();await $('#draw-panel-close').click();
   const before=await read();
   await drag(x,300,25,60);
   const moved=await read();assert.equal(moved.id,before.id);assert.equal(moved.count,before.count);
   assert.notDeepEqual(moved.coords,before.coords);
 }
});

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('wrangler/package.json'))('esbuild');
const result = await build({ stdin: { contents: `export * from './src/lib/drawing/transform'; export * from './src/lib/drawing/icon-picker';export * from './src/lib/drawing/marker';export * from './src/lib/drawing/shape-geometry'; export * from './src/lib/drawing/labels'; export * from './src/lib/drawing/readout'; export * from './src/lib/drawing/radial'; export * from './src/lib/drawing/snap'; export * from './src/lib/drawing/model'; export * from './src/lib/drawing/history'; export * from './src/lib/drawing/layers'; export * from './src/lib/drawing/geometry'; export { applyProperties } from './src/lib/drawing/properties'; export * from './src/lib/drawing/templates'; export * from './src/lib/drawing/legend'; export * from './src/lib/drawing/measurements'; export * from './src/lib/drawing/imports'; export * from './src/lib/drawing/file-exports';`, resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`);
test('versioned project restoration excludes credentials, validates geometry and preserves properties', () => {
  const p = m.blankProject(); p.features.push(m.newFeature('marker', { type: 'Point', coordinates: [77, 28] }, { name: '<script>hello</script>', stroke: '#abcdef' }));
  const serialized = m.serializeProject({ ...p, token: 'private', id: 'private-id' });
  assert.equal(serialized.includes('private'), false);
  const restored = m.restoreProject(serialized); assert.equal(restored.features[0].properties.name, 'hello');
  assert.equal(restored.features[0].properties.stroke, '#abcdef');
  assert.throws(() => m.restoreProject(JSON.stringify({ ...p, version: 99 })));
  assert.throws(() => m.newFeature('marker', { type: 'Point', coordinates: [181, 0] }));
  assert.throws(() => m.newFeature('polygon', { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] }));
  assert.throws(() => m.projectSchema.parse({ ...p, features: [p.features[0], p.features[0]] }));
});
test('history restores edits, invalidates redo and does not mutate stored snapshots', () => {
  const p = m.blankProject(); const history = new m.ProjectHistory(p);
  p.title = 'Edited'; history.commit(p); assert.equal(history.undo().title, 'My drawn map');
  assert.equal(history.redo().title, 'Edited'); const copy = history.value; copy.title = 'Uncommitted'; assert.equal(history.value.title, 'Edited');
  history.undo(); p.title = 'Different'; history.commit(p); assert.equal(history.canRedo, false);
});
test('locked layers reject edits and deletes; duplicate, ordering and visibility preserve identity', () => {
  let p = m.blankProject(); const f = m.newFeature('marker', { type: 'Point', coordinates: [0, 0] }); p.features.push(f);
  p = m.changeLayer(p, f.id, 'duplicate'); assert.equal(p.features.length, 2); assert.notEqual(p.features[1].id, f.id);
  p = m.changeLayer(p, f.id, 'up'); assert.equal(p.features[1].id, f.id);
  p = m.changeLayer(p, f.id, 'lock'); assert.throws(() => m.changeLayer(p, f.id, 'delete')); assert.throws(() => m.updateFeature(p, f.id, f => f.properties.name = 'changed'));
  p = m.changeLayer(p, f.id, 'visibility'); assert.equal(p.features[1].properties.hidden, true);
});
test('geographic distance, area, radii and overlapping coverage use real coordinates', () => {
  const line = m.newFeature('line', { type: 'LineString', coordinates: [[0, 0], [1, 0]] });
  assert.ok(Math.abs(m.measurements(line).distance - 111195) < 2);
  const small = m.radiusFeature([0, 0], 1000); const large = m.radiusFeature([0, 0], 2000);
  assert.ok(Math.abs(m.measurements(small).area - Math.PI * 1e6) / (Math.PI * 1e6) < 0.002);
  assert.equal(m.matchingZones([small, large], [0, 0]).length, 2);
  assert.equal(m.matchingZones([small, large], [1, 0]).length, 0);
  assert.throws(() => m.radiusFeature([0, 0], -1));
  assert.equal(m.measurements(small).diameter, 2000);
});
test('project limits reject excessive features, vertices, payloads and incompatible feature types', () => {
  const p = m.blankProject();
  p.features = Array.from({ length: 201 }, () => m.newFeature('marker', { type: 'Point', coordinates: [0, 0] }));
  assert.throws(() => m.projectSchema.parse(p));
  assert.throws(() => m.newFeature('line', { type: 'LineString', coordinates: Array.from({ length: 2001 }, () => [0, 0]) }));
  assert.throws(() => m.newFeature('text', { type: 'LineString', coordinates: [[0, 0], [1, 1]] }));
  assert.throws(() => m.restoreProject(' '.repeat(m.LIMITS.bytes + 1)));
  assert.throws(() => m.newFeature('marker', { type: 'Point', coordinates: [Infinity, 0] }));
});
test('contextual properties validate styles, edit coordinates and regenerate exact radii', () => {
  const circle = m.radiusFeature([0, 0], 1000);
  const form = new FormData(); form.set('radiusMeters', '2000'); form.set('coordinates', '[1,2]'); form.set('fill', '#ffcc00');
  const updated = m.applyProperties(circle, form);
  assert.deepEqual(updated.properties.center, [1, 2]); assert.equal(updated.properties.radiusMeters, 2000); assert.equal(updated.properties.fill, '#ffcc00');
  const miles = new FormData(); miles.set('radiusUnit', 'miles'); miles.set('radiusMeters', '2');
  const changed = m.applyProperties(updated, miles); assert.equal(changed.properties.radiusMeters, 3218.688);
  assert.notDeepEqual(changed.geometry, updated.geometry);
  const editable = m.editingGeometry(changed.geometry); assert.notDeepEqual(editable, changed.geometry);
  for (const [lng, lat] of editable.coordinates[0]) { assert.equal(lng, Number(lng.toFixed(7))); assert.equal(lat, Number(lat.toFixed(7))); }
  assert.ok(m.matchingZones([updated], [1, 2]).length);
  form.set('fillOpacity', '2'); assert.throws(() => m.applyProperties(circle, form));
});
test('every starter template contains valid editable features; legend excludes hidden entries', () => {
  for (const name of m.TEMPLATE_NAMES) {
    const p = m.blankProject(); p.features = m.templateFeatures(name, [77, 28]);
    assert.ok(m.projectSchema.safeParse(p).success, name); assert.ok(p.features.length >= 3);
    const count = p.features.length; p.features[0].properties.hidden = true; p.features[1].properties.legend = false;
    assert.equal(m.legendEntries(p).length, count - 2);
  }
});
test('measurement preferences change labels without changing the source geometry', () => {
  const f = m.radiusFeature([0, 0], 1609.344); const original = JSON.stringify(f);
  const p = m.blankProject(); p.distanceUnit = 'miles'; p.areaUnit = 'acres';
  assert.match(m.measurementSummary(f, p), /Radius: 1 miles/); assert.match(m.measurementSummary(f, p), /acres/);
  assert.equal(JSON.stringify(f), original);
});
test('radius containment and area remain local across the antimeridian', () => {
  const f = m.radiusFeature([179.99, 0], 5000);
  assert.equal(m.matchingZones([f], [-179.99, 0]).length, 1);
  assert.equal(m.matchingZones([f], [0, 0]).length, 0);
  assert.ok(Math.abs(m.measurements(f).area - Math.PI * 25000000) / (Math.PI * 25000000) < .002);
});
test('imports preview invalid and unsupported geometries, sanitize names and migrate marker maps', () => {
  const result = m.normalizeImport({ type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2, 50] }, properties: { name: '<img src=x>Safe', stroke: '#abcdef' } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [500, 2] }, properties: {} },
    { type: 'Feature', geometry: { type: 'GeometryCollection', geometries: [] }, properties: {} },
  ] });
  assert.equal(result.project.features.length, 1); assert.equal(result.warnings.length, 3); assert.equal(result.project.features[0].properties.name, 'Safe');
  const migrated = m.markerProject({ title: 'Locations', markers: [{ title: 'Office', lat: 28, lng: 77, color: 'red', icon: 'circle' }], settings: {} });
  assert.equal(migrated.features[0].properties.stroke, '#ba3a39'); assert.deepEqual(migrated.viewport.center, [77, 28]);
  assert.throws(() => m.normalizeImport({ id: 'private', token: 'secret' }));
});
test('data exports are credential-free, exclude hidden features and report GPX limitations', () => {
  const p = m.blankProject(); p.features = m.templateFeatures('Event venue', [0, 0]); p.features[2].properties.name = 'A & <B>';
  const geojson = JSON.parse(m.exportData(p, 'geojson').text); assert.equal(geojson.features.length, p.features.length);
  const gpx = m.exportData(p, 'gpx'); assert.ok(gpx.warnings.length >= 2); assert.match(gpx.text, /A &amp; /); assert.equal(m.escapeXml('<B>&'), '&lt;B&gt;&amp;'); assert.ok(gpx.text.indexOf('<wpt') < gpx.text.indexOf('<trk>'));
  const kml = m.exportData(p, 'kml'); assert.match(kml.text, /<Polygon>/); assert.match(kml.text, /<LineString>/);
  p.features[0].properties.hidden = true; assert.equal(JSON.parse(m.exportData(p, 'geojson').text).features.length, p.features.length - 1);
  assert.equal(JSON.parse(m.exportData({ ...p, token: 'secret' }, 'json').text).token, undefined);
  assert.equal(m.normalizeImport(geojson).project.features.length, p.features.length);
});

const view={project:([x,y])=>({x:x*10,y:y*10}),unproject:({x,y})=>[x/10,y/10]};
test('screen snapping preserves locked endpoints, excludes hidden geometry and resolves crossings',()=>{
 const a=m.newFeature('line',{type:'LineString',coordinates:[[0,0],[10,0]]},{locked:true});
 const b=m.newFeature('rectangle',{type:'Polygon',coordinates:[[[3,-4],[8,-4],[8,5],[3,5],[3,-4]]]});
 const index=new m.SnapIndex(view,[a,b,m.newFeature('marker',{type:'Point',coordinates:[[15,0]][0]},{hidden:true})]);
 const hit=(x,y)=>index.find({x,y},10,()=>true);
 assert.deepEqual(hit(95,3).position,[10,0]);assert.equal(hit(150,0),undefined);
 assert.equal(hit(31,1).kind,'Intersection');assert.equal(hit(30,26).kind,'Edge');
 assert.equal(hit(32,-42).kind,'Vertex');assert.equal(hit(51,2).kind,'Midpoint');
 assert.deepEqual(a.geometry.coordinates,[[0,0],[10,0]]);
});

test('live route and area readouts use the project units and warn on crossings',()=>{
 const p=m.blankProject(),line=m.newFeature('polyline',{type:'LineString',coordinates:[[0,0],[0,1],[0,2]]});
 assert.match(m.describe(line,p).summary,/222.4 km/);p.distanceUnit='miles';
 assert.match(m.describe(line,p).segments[0],/69.09 mi/);
 const f=m.newFeature('rectangle',{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]});
 assert.match(m.describe(f,p).summary,/Perimeter.*Area.*Dimensions/);
 f.geometry.coordinates[0].reverse();
 [f.geometry.coordinates[0][1],f.geometry.coordinates[0][2]]=[f.geometry.coordinates[0][2],f.geometry.coordinates[0][1]];
 assert.match(m.describe(f,p).summary,/crossing/);
});

test('circle boundary and both external tangent constraints are geographic and bounded',()=>{
 const a=[0,0],b=[.03,0],c=m.radiusFeature(a,1000),other=m.radiusFeature([.001,0],800);
 const proj=([x,y])=>({x:x*10000,y:y*10000});
 const snap=(pos,kind,anchor,r)=>m.circleTarget([other,c],pos,proj(pos),proj,10,k=>k===kind,'',anchor,r);
 const near=[.0091,0];
 assert.ok(Math.abs(m.meters(a,snap(near,'Boundary').position)-1000)<.001);
 const edge=snap(near,'Tangent',b).position;
 assert.ok(Math.abs(m.meters(a,b)-m.meters(b,edge)-1000)<.001);
 assert.ok(Math.abs(m.meters(a,snap([.018,0],'Tangent',undefined,1000).position)-2000)<.001);
 assert.equal(snap([.015,0],'Tangent',b),undefined);
 assert.equal(c.properties.radiusMeters,1000);
});

test('optional labels and zoom widths survive a version-one round trip',()=>{
 const p=m.blankProject(),f=m.radiusFeature([1,1],1000);
 assert.equal(m.widthAt(f.properties,16),3);
 f.properties.labels=['Center','Radius'];f.properties.scaleZoom=10;p.features.push(f);
 const copy=m.restoreProject(m.serializeProject(p)),style=copy.features[0].properties;
 assert.deepEqual([0,10,11,20].map(z=>m.widthAt(style,z)),[1,3,6,64]);
 assert.match(m.labels(copy.features,copy)[1].text,/Radius 1 km/);
 style.hidden=true;assert.deepEqual(m.labels(copy.features,copy),[]);
});
test('projected grid performance for mixed scenes',()=>{
 for(const n of [10,50,100,200]){
  const features=Array.from({length:n},(_,i)=>i%20===0?m.radiusFeature([i%20,Math.floor(i/20)],200):m.newFeature('polyline',{type:'LineString',coordinates:Array.from({length:12},(_,j)=>[i%20+j/100,Math.floor(i/20)+j%3/10])}));
  const p=m.blankProject();p.features=features;m.serializeProject(p);
  const start=performance.now(),idx=new m.SnapIndex({project:([x,y])=>({x:x*70,y:y*70}),unproject:({x,y})=>[x/70,y/70]},features),built=performance.now();
  let hits=0;for(let i=0;i<1000;i++)if(idx.find({x:i%20*70,y:Math.floor((i%n)/20)*70},10,()=>true))hits++;
  console.log(n,'features',Math.round(built-start),'ms build',Math.round(performance.now()-built),'ms per 1000 queries');assert.ok(hits);
 }
});

test('a full 2000-vertex path retains exact snap anchors after backup import',()=>{
 const p=m.blankProject();
 const path=Array.from({length:2000},(_,i)=>[i/1000, i%2/1000]);
 p.features=[m.newFeature('polyline',{type:'LineString',coordinates:path})];
 const imported=m.restoreProject(m.serializeProject(p));
 const idx=new m.SnapIndex({project:([x,y])=>({x:x*2e4,y:y*2e4}),unproject:({x,y})=>[x/2e4,y/2e4]},imported.features);
 assert.deepEqual(idx.find({x:20004,y:3},10,()=>true).position,path[1000]);
});

test('shape movement preserves identity, labels and all rings, including the date line',()=>{
 const f=m.newFeature('polygon',{type:'Polygon',coordinates:[[[178,1],[179,1],[179,4],[178,1]],[[178.4,1.1],[178.5,1.1],[178.5,1.2],[178.4,1.1]]]},{labels:['Area'],description:'Park'});
 const next=m.translateShape(f,[179,2],[-179,3]);
 assert.equal(next.id,f.id);assert.deepEqual(next.properties,f.properties);
 assert.deepEqual(next.geometry.coordinates[0][1],[-179,2]);
 assert.equal(next.geometry.coordinates[1].length,4);
 assert.deepEqual(f.geometry.coordinates[0][1],[179,1]);
 assert.throws(()=>m.translateShape(f,[0,0],[0,89]));
 assert.deepEqual(m.grips(f,false),[]);
 const handles=m.grips(f,true);
 const inserted=m.reshape(f,handles[1],[178.5,0]);
 assert.equal(inserted.geometry.coordinates[0].length,5);
 assert.deepEqual(m.reshape(inserted,m.grips(inserted,true)[2],[0,0],true),f);
 assert.throws(()=>m.reshape(f,handles[0],[0,0],true));
});
test('rectangle edits preserve side alignment and circle translation preserves meters',()=>{
 const rect=m.newFeature('rectangle',{type:'Polygon',coordinates:[[[0,0],[2,0],[2,1],[0,1],[0,0]]]});
 const handles=m.grips(rect,true);assert.equal(handles.length,8);
 for(const h of handles){
  const next=m.reshape(rect,h,[4,3]);assert.equal(next.properties.kind,'rectangle');
  assert.ok(m.rectangular(next.geometry.coordinates[0]));assert.equal(next.id,rect.id);
 }
 const c=m.radiusFeature([0,0],300);
 const moved=m.translateShape(c,[0,0],[10,42]);assert.equal(moved.properties.radiusMeters,300);
 assert.ok(Math.abs(m.meters([10,42],moved.geometry.coordinates[0][0])-300)<.001);
});
test('full project and long path edits leave neighbours unchanged',()=>{
 const p=m.blankProject();
 const path=Array.from({length:2000},(_,i)=>[i/1000,i%2/1000]);
 const f=m.newFeature('polyline',{type:'LineString',coordinates:path});
 p.features=[f,...Array.from({length:199},(_,i)=>m.newFeature('marker',{type:'Point',coordinates:[i/10,0]}))];
 const history=new m.ProjectHistory(p),start=performance.now();
 const h=m.grips(f,true)[2000];const next=m.reshape(f,h,[3,4]);
 history.commit({...p,features:[next,...p.features.slice(1)]});
 console.log('200 features, 2,000 point edit and history commit',Math.round(performance.now()-start),'ms');
 assert.deepEqual(history.value.features.slice(1),p.features.slice(1));
 assert.deepEqual(history.undo().features[0],f);assert.deepEqual(history.redo().features[0],next);
});

test('licensed registry, keyword aliases and persisted marker sequences',async()=>{
 const list=m.registry;
 assert.equal(new Set(list.map(e=>e.id)).size,list.length);
 for(const [term,ids] of Object.entries({bike:['bicycle'],medical:['hospital','pharmacy','medical-bag'],india:['flag-in','taj-mahal'],food:['silverware-fork-knife'],delivery:['truck','warehouse']})){
   for(const id of ids)assert.ok(list.some(e=>e.id===id&&m.matches(e,term)),id);
 }
 const old=m.newFeature('marker',{type:'Point',coordinates:[1,1]});
 assert.equal(old.properties.pin,undefined);
 const pin={...m.pinDefaults(),type:'number',value:23};
 const a=m.newFeature('marker',old.geometry,{pin});
 assert.equal(m.nextPin(pin,[old,a]).value,24);assert.equal(m.letters(27),'AA');
 assert.ok(m.pointed(a.properties));assert.equal(m.rotatable(a),false);
 const p=m.blankProject();p.features=[old,a];
 assert.deepEqual(m.restoreProject(m.serializeProject(p)).features,p.features);
 assert.match(decodeURIComponent(await m.artwork(a.properties)),/>23<\/text>/);
});
test('local projection rotates every ring with stable identity, area and reference',()=>{
 const ring=[[77,28],[77.01,28],[77.01,28.01],[77,28.01],[77,28]];
 const hole=ring.map(([x,y])=>[77.002+(x-77)*.2,28.002+(y-28)*.2]);
 const a=m.newFeature('polygon',{type:'Polygon',coordinates:[ring,hole]});
 const b=m.frame(a).rotate(45);
 assert.equal(b.id,a.id);assert.notDeepEqual(a.geometry,b.geometry);
 for(const r of b.geometry.coordinates){assert.equal(r.length,5);assert.deepEqual(r[0],r.at(-1));}
 for(const key of ['area','distance'])assert.ok(Math.abs(m.measurements(a)[key]/m.measurements(b)[key]-1)<.001);
 let f=a;
 for(const angle of [15,30,45,90,180,270,359.5,1,-1,0,...Array.from({length:100},(_,i)=>i%2?0:33)])f=m.frame(f).rotate(angle);
 m.coordinatesOf(f).forEach((p,i)=>assert.ok(m.meters(p,m.coordinatesOf(a)[i])<.001));
 const changed=m.reshape(b,m.grips(b,true)[0],[77,28]);
 assert.notDeepEqual(m.frame(changed).rotate(0).geometry,a.geometry);
 const rect=m.newFeature('rectangle',{type:'Polygon',coordinates:[ring]});
 const rotated=m.frame(rect).rotate(35),resized=m.reshape(rotated,m.grips(rotated,true)[0],[76.997,28.004]);
 assert.equal(resized.properties.kind,'rectangle');assert.notDeepEqual(resized.geometry,rotated.geometry);
 const {project,local}=m.frame(resized);const pts=resized.geometry.coordinates[0].map(p=>local(project(p)));
 assert.ok(Math.abs(pts[0].y-pts[1].y)<1e-9&&Math.abs(pts[1].x-pts[2].x)<1e-9);
 const p=m.blankProject();p.features=[resized,b];
 assert.deepEqual(m.restoreProject(m.serializeProject(p)),p);
 assert.equal(JSON.parse(m.exportData(p,'geojson').text).features[1].properties.rotation,45);
});
test('angle snapping, eligibility, point orientation and complex stroke performance',()=>{
 assert.equal(m.snapAngle(359,15),0);assert.equal(m.snapAngle(44,15),45);assert.equal(m.snapAngle(40,15),undefined);assert.equal(m.snapAngle(41,15,45),45);
 for(const kind of ['line','polyline','arrow','freehand','highlighter']){
  const f=m.newFeature(kind,{type:'LineString',coordinates:[[1,1],[2,2]]});
  const next=m.frame(f).rotate(-90);assert.notDeepEqual(next.geometry,f.geometry);assert.equal(next.properties.rotation,270);
  f.properties.locked=true;assert.throws(()=>m.frame(f).rotate(90));
 }
 for(const kind of ['marker','text']){
  const f=m.newFeature(kind,{type:'Point',coordinates:[4,5]},kind==='marker'?{pin:{...m.pinDefaults(),type:'standalone'}}:{});
  assert.deepEqual(m.frame(f).rotate(45).geometry,f.geometry);
 }
 const f=m.newFeature('polyline',{type:'LineString',coordinates:Array.from({length:2000},(_,i)=>[77+i/1e5,28+(i%2)/1e4])});
 const frame=m.frame(f),start=performance.now();
 for(let i=0;i<100;i++)assert.equal(frame.rotate(i).geometry.coordinates.length,2000);
 console.log('100 rotations of 2000 vertices',Math.round(performance.now()-start),'ms');
 for(const n of [10,50,100,200]){
  const p=m.blankProject();p.features=Array.from({length:n},(_,i)=>m.newFeature('marker',{type:'Point',coordinates:[77+i/1000,28]},{pin:{...m.pinDefaults(),type:'symbol',id:'hospital',caption:'Place '+i}}));
  const start=performance.now(),size=m.serializeProject(p).length;
  console.log(n,'markers',size,'bytes',Math.round(performance.now()-start),'ms to serialize');
 }
});

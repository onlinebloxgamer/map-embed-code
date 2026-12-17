import {transformOverlay,type TransformDrag} from './transform-overlay';
import {pointed} from './marker';
import type { Map as Libre } from 'maplibre-gl';
import type { DrawingFeature as Feature, Position } from './model';
import type { gestures } from './gestures';
import { circleAt, grips, reshape, translateShape, type Grip } from './shape-geometry';
import { meters } from './radial';
import { gap, type XY } from './snap';
import { coordinatesOf } from './geometry';

type Drag={transform?:TransformDrag;id:number; original:Feature; start:XY; anchor?:Position; handle?:Grip; moved:boolean; next?:Feature; error?:string};
export function shapeEditor(map:Libre,guide:ReturnType<typeof gestures>,hit:(q:XY,touch:boolean)=>string|undefined,
  preview:(f:Feature)=>void,commit:(f:Feature)=>void,status:(s:string)=>void){
  const host=map.getContainer(),root=host.closest<HTMLElement>('#drawing-editor')!;
  const button=(id:string)=>root.querySelector<HTMLButtonElement>('#'+id)!;
  const outline=document.createElementNS('http://www.w3.org/2000/svg','svg');
  outline.setAttribute('class','object-outline');outline.setAttribute('aria-hidden','true');
  const path=document.createElementNS(outline.namespaceURI,'path');
  outline.append(path);host.after(outline);
  const layer=document.createElement('div');layer.className='shape-grips';host.append(layer);
  const overlay=transformOverlay(map,root,host);
  let current:Feature|undefined,editing=false,active:Grip|undefined,drag:Drag|undefined;
  let space=false,frame=0,suppress=false,targets:Grip[]=[];
  const project=(p:Position)=>map.project(p);
  const point=(e:PointerEvent)=>{const rect=host.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};};
  const unproject=(q:XY)=>map.unproject([q.x,q.y]).wrap().toArray() as Position;
  function drawOutline(f:Feature){
    const g=f.geometry;
    if(g.type==='Point'){
      const {x,y}=project(g.coordinates);if(pointed(f.properties)){path.setAttribute('d','M'+(x-5)+' '+y+'h10m-5 -5v10');return;}
      path.setAttribute('d','M'+(x-21)+' '+y+'a21 21 0 1 0 42 0a21 21 0 1 0 -42 0');return;
    }
    const paths=g.type==='LineString'?[g.coordinates]:g.coordinates;
    path.setAttribute('d',paths.map(r=>'M'+r.map(p=>{const q=project(p);return q.x+','+q.y;}).join('L')).join(''));
  }
  function actions(){
    const kind=current?.properties.kind;
    host.dataset.selection=current?(current.properties.locked?'locked':editing?'edit':'move'):'none';
    const canEdit=current&&!current.properties.locked&&!current.properties.center&&current.geometry.type!=='Point';
    root.dataset.editing=String(editing);
    button('edit-shape').hidden=!canEdit||editing;
    button('shape-done').hidden=!editing;
    button('shape-undo').hidden=!editing;
    button('shape-undo').disabled=button('draw-undo').disabled;
    button('shape-convert').hidden=!editing||kind!=='rectangle';
    button('vertex-delete').hidden=!editing||['line','arrow','rectangle'].includes(kind??'');
    button('vertex-delete').disabled=!active;
    if(current){
      button('draw-instructions').textContent=current.properties.locked?'Locked. Unlock in Layers to edit.':
        !editing?'Drag the object to move it. Click empty space to deselect.':
        kind==='rectangle'?'Drag a corner or side to resize.':kind==='line'||kind==='arrow'?'Drag an endpoint. Choose Done to finish.':
        'Drag a vertex or use a small + to add one. Select a vertex to remove it.';
    }
  }
  function render(){
    layer.replaceChildren();path.removeAttribute('d');actions();overlay.layout(editing?undefined:current);
    if(!current)return;
    drawOutline(current);
    targets=grips(current,editing);
    const fragment=document.createDocumentFragment();
    const w=host.clientWidth,h=host.clientHeight;
    for(const [i,t] of targets.entries()){
      const q=project(t.point);
      if(q.x< -24||q.y< -24||q.x>w+24||q.y>h+24)continue;
      const b=document.createElement('button');b.type='button';b.className='shape-grip';
      b.style.left=q.x+'px';b.style.top=q.y+'px';b.dataset.handle=t.kind;b.dataset.slot=String(i);
      const verb={vertex:'Select vertex',midpoint:'Insert vertex after',corner:'Resize corner',edge:'Resize side',center:'Move center',radius:'Resize radius'}[t.kind];
      b.title=verb+' '+(t.index+1);b.setAttribute('aria-label',b.title);
      if(t.kind==='vertex')b.setAttribute('aria-pressed',String(active?.index===t.index&&active.ring===t.ring));
      b.onclick=e=>{e.stopPropagation();activate(t);};
      fragment.append(b);
    }
    layer.append(fragment);
  }
  function save(next:Feature){
    try{commit(next);}catch(e){status(e instanceof Error?e.message:'Check the geometry.');if(current)preview(current);render();}
  }
  function activate(t:Grip){
    if(!current)return;
    if(t.kind==='radius'){button('exact-edit').click();return;}
    if(t.kind==='center'||t.kind==='corner'||t.kind==='edge'){
      if(button('draw-panel').hidden)button('draw-reopen').click();
      root.querySelector<HTMLDetailsElement>('.draw-advanced')!.open=true;
      root.querySelector<HTMLElement>('[name=coordinates]')!.focus();return;
    }
    if(t.kind==='midpoint'){
      try{active=undefined;save(reshape(current,t,t.point));}catch(e){status(String(e));}return;
    }
    active=t;actions();
    layer.querySelectorAll<HTMLElement>('[data-handle=vertex]').forEach(b=>b.setAttribute('aria-pressed',String(targets[Number(b.dataset.slot)]===t)));
  }
  function removeVertex(){
    if(!current||!editing)return;
    if(!active){status('Choose a vertex to delete.');return;}
    try{const next=reshape(current,active,active.point,true);active=undefined;save(next);}
    catch(e){status((e as Error).message);}
  }
  function edit(value:boolean){
    cancel();editing=value;active=undefined;
    if(value&&!button('draw-panel').hidden)button('draw-panel-close').click();
    render();button(value?'shape-done':'edit-shape').focus({preventScroll:true});
  }
  button('edit-shape').onclick=()=>edit(true);
  button('shape-done').onclick=()=>edit(false);
  button('vertex-delete').onclick=removeVertex;
  button('shape-convert').onclick=()=>{if(current?.properties.kind==='rectangle')save({...current,properties:{...current.properties,kind:'polygon'}});};

  function change(d:Drag,q:XY,alt:boolean){
    const f=d.original,t=d.handle,c=f.properties.center,r=f.properties.radiusMeters;
    const anchor=t?.point??c??(f.geometry.type==='Point'?f.geometry.coordinates:undefined);
    if(!anchor){
      const from=unproject(d.start),to=unproject(q);
      if(!d.anchor||alt)return translateShape(f,from,to);
      // Snap the closest grabbed vertex once and apply one common offset.
      const proposed:Position=[d.anchor[0]+to[0]-from[0],d.anchor[1]+to[1]-from[1]];
      const target=guide.snap(project(proposed),f.id,false);
      return translateShape(f,d.anchor,target);
    }
    const a=project(anchor),target={x:a.x+q.x-d.start.x,y:a.y+q.y-d.start.y};
    const radius=t?.kind==='radius';
    const p=guide.snap(target,f.id,alt,radius?c:undefined,radius?undefined:r);
    if(c&&r)return radius?circleAt(f,c,meters(c,p)):circleAt(f,p,r);
    if(!t)return {...f,geometry:{type:'Point' as const,coordinates:p}};
    return reshape(f,t,p);
  }
  function update(d:Drag,q:XY,alt:boolean,shift:boolean){
    frame=0;
    try{
      const next=d.transform?overlay.change(d.transform,q,shift):change(d,q,alt);
      if(!editing)overlay.layout(next);
      preview(next);drawOutline(next);d.next=next;d.error=undefined;
      if(next.geometry.type!=='Point')guide.show(next,unproject(q),true,d.handle?Math.max(0,d.handle.index-Number(d.handle.kind==='vertex')):undefined);
    }catch(e){d.error=(e as Error).message;d.next=undefined;}
  }
  function release(){
    const d=drag;drag=undefined;cancelAnimationFrame(frame);frame=0;
    if(d&&host.hasPointerCapture(d.id))host.releasePointerCapture(d.id);
    layer.hidden=false;overlay.clear();delete root.dataset.dragging;guide.clear();
    if(current)guide.handlesFor(current);
  }
  function cancel(){
    if(!drag)return false;
    const d=drag;release();suppress=true;
    if(d.moved){preview(d.original);render();}
    return true;
  }
  host.addEventListener('dblclick',e=>{
    if(!current||editing||button('edit-shape').hidden||e.target!==map.getCanvas())return;
    const box=host.getBoundingClientRect();
    if(hit({x:e.clientX-box.left,y:e.clientY-box.top},false)===current.id){
      e.preventDefault();edit(true);
    }
  },true);
  host.addEventListener('pointerdown',e=>{
    if(drag){cancel();return;}
    suppress=false;
    if(!current||current.properties.locked||space||!e.isPrimary||e.button!==0)return;
    const el=e.target as HTMLElement;
    if(el.closest('.maplibregl-ctrl,.maplibregl-popup'))return;
    const action=el.closest<HTMLElement>('[data-transform]')?.dataset.transform;
    const grip=el.closest<HTMLElement>('[data-slot]');
    const handle=grip?targets[Number(grip.dataset.slot)]:undefined;
    const start=point(e);
    if(!action&&!handle&&(editing|| (el.closest<HTMLElement>('[data-object-id]')?.dataset.objectId??hit(start,e.pointerType==='touch'))!==current.id))return;
    drag={id:e.pointerId,original:current,start,handle,moved:false};
    if(action)drag.transform=overlay.start(action,current,start);
    else if(!handle&&!current.properties.center&&current.geometry.type!=='Point'){
      let nearest=24;
      for(const p of coordinatesOf(current)){
        const distance=gap(project(p),start);
        if(distance<nearest){nearest=distance;drag.anchor=p;}
      }
    }
    host.setPointerCapture(e.pointerId);
    map.getCanvas().focus({preventScroll:true});
  },true);
  // Keep MapLibre navigation enabled for all unclaimed gestures.
  for(const name of ['mousedown','touchstart'])host.addEventListener(name,e=>{
    if(!drag)return;
    e.stopPropagation();
    if(e.cancelable)e.preventDefault();
  },{capture:true,passive:false});
  host.addEventListener('pointermove',e=>{
    const d=drag;if(!d||d.id!==e.pointerId)return;
    const q=point(e);
    if(!d.moved&&gap(d.start,q)<(e.pointerType==='touch'?7:4))return;
    d.moved=true;layer.hidden=true;root.dataset.dragging=d.transform?.action??d.handle?.kind??'object';
    cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>update(d,q,e.altKey,e.shiftKey));
  });
  host.addEventListener('pointerup',e=>{
    const d=drag;if(!d||d.id!==e.pointerId)return;
    suppress=true;
    if(d.moved){
      cancelAnimationFrame(frame);update(d,point(e),e.altKey,e.shiftKey);release();
      active=undefined;
      if(d.next)save(d.next);
      else{preview(d.original);render();status(d.error??'Edit cancelled.');}
    }else{release();if(d.handle)activate(d.handle);if(d.transform?.action==='rotate')host.querySelector<HTMLButtonElement>('[data-transform=rotate]')!.click();}
  });
  host.addEventListener('click',e=>{if(suppress&&e.detail){e.stopPropagation();suppress=false;}},true);
  for(const event of ['lostpointercapture','pointercancel'])host.addEventListener(event,()=>cancel());
  window.addEventListener('blur',()=>{space=false;cancel();});
  window.addEventListener('keydown',e=>{
    if(!current||!(e.target instanceof HTMLElement)||e.target.closest('input,textarea,select,dialog'))return;
    if(e.key==='Escape'&&(drag||editing)){e.stopImmediatePropagation();if(!cancel())edit(false);}
    if(e.code==='Space'&&!(e.target as HTMLElement).closest('button,summary'))space=true;
  },true);
  window.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});
  map.on('move',()=>{if(current){cancel();drawOutline(current);overlay.layout(editing?undefined:current);layer.hidden=true;}});
  map.on('moveend',()=>{layer.hidden=false;if(current)render();});
  return {
    cancel,removeVertex,get editing(){return editing;},
    sync(f?:Feature){
      cancel();
      if(!f||f.id!==current?.id||f.properties.locked||f.properties.hidden||f.geometry.type==='Point')editing=false;
      active=undefined;current=f?.properties.hidden?undefined:f;render();
    }
  };
}

import {decorate,pointed,nextPin} from './marker';
import {type Map as Libre } from 'maplibre-gl';
import type { DrawingTool } from './engine';
import { newFeature,type DrawingFeature as Feature,type DrawingProject,type Position,type FeatureKind } from './model';
import { SnapIndex,gap,type XY } from './snap';
import {widthAt} from './labels';
import { circleTarget,meters } from './radial';
import { radiusFeature } from './geometry';
import { describe } from './readout';

export function gestures(map:Libre,state:()=>DrawingProject,mode:()=>DrawingTool,
  style:()=>Feature|undefined,finish:(f:Feature)=>void,status:(s:string)=>void){
  const container=map.getContainer(),root=container.closest<HTMLElement>('#drawing-editor')!;
  const el=(id:string)=>root.querySelector<HTMLElement>('#'+id)!;
  const switches=new Map(Array.from(root.querySelectorAll<HTMLInputElement>('[data-snap]'),input=>[input.dataset.snap!,input] as const));
  const checked=(k:string)=>switches.get(k)?.checked??false;
  const canvas=document.createElement('canvas');
  canvas.className='drawing-guide';canvas.setAttribute('aria-hidden','true');container.after(canvas);
  const ghost=document.createElement('div');
  ghost.className='pin-ghost';ghost.hidden=true;container.after(ghost);
  let cached:Feature|undefined;
  const ctx=canvas.getContext('2d')!;
  const tag=el('snap-tag'),card=el('live-size');
  let selection:Feature|undefined;
  let points:Position[]=[],index:SnapIndex|undefined,frame=0,touch=false,space=false;
  let extending:Feature|undefined;
  const straight=()=>['line','polyline','distance','arrow'].includes(mode());
  function resume(){
    if(!straight()||!checked('Continue')||points.length)return;
    const last=[...state().features].reverse().find(f=>!f.properties.hidden&&!f.properties.locked&&f.geometry.type==='LineString');
    if(last?.geometry.type==='LineString')points=[last.geometry.coordinates.at(-1)!];
  }
  let cursor:XY|undefined,alt=false,previous:Position|undefined;
  const project=(p:Position)=>map.project([p[0]+360*Math.round((map.getCenter().lng-p[0])/360),p[1]]);
  const unproject=(p:XY):Position=>map.unproject([p.x,p.y]).wrap().toArray() as Position;
  const tol=()=>touch?18:10;
  const supports=()=>['circle','line','arrow','distance','polyline','polygon','area','rectangle','marker','text'].includes(mode());
  const polygon=()=>['polygon','area'].includes(mode());
  function clear(){
    ghost.hidden=true;cancelAnimationFrame(frame);frame=0;
    ctx.clearRect(0,0,canvas.width,canvas.height);tag.hidden=card.hidden=true;
  }
  function reset(){
    selection=undefined;root.dataset.unfinished='false';clear();extending=undefined;points=[];cursor=previous=undefined;if(index)index.last='';
  }
  function locate(q:XY,anchor?:Position,moving?:number,exclude?:string){
    tag.hidden=true;
    if(polygon()&&points.length>=3&&gap(q,project(points[0]))<=tol())return points[0];
    if(alt||!checked('Smart'))return unproject(q);
    index??=new SnapIndex({project,unproject},state().features);
    const last=index.last;
    let hit=index.find(q,tol(),checked,exclude);
    const circle=circleTarget(state().features,unproject(q),q,project,tol(),checked,last,anchor,moving,exclude);
    if(circle&&(!hit||circle.score<hit.score))hit=circle;
    index.last=hit?.key??'';
    if(!hit)return unproject(q);
    const pos=project(hit.position);
    tag.style.left=pos.x+'px';tag.style.top=pos.y+'px';tag.textContent=hit.kind;tag.hidden=false;
    return hit.position;
  }
  function geometry(p:Position):Feature['geometry']{
    if(!points.length||points.length===1&&gap(project(points[0]),project(p))<.01)return {type:'Point',coordinates:p};
    const [a]=points;
    if(mode()==='rectangle')return {type:'Polygon',coordinates:[[a,[p[0],a[1]],p,[a[0],p[1]],a]]};
    const path=[...points];
    if(gap(project(path.at(-1)!),project(p))>.01)path.push(p);
    if(polygon()&&path.length>=3){
      if(path.at(-1)!==a)path.push(a);
      return {type:'Polygon',coordinates:[path]};
    }
    return {type:'LineString',coordinates:path};
  }
  function show(f:Feature,p:Position,live=true,segmentIndex?:number){
    const {segments,summary}=describe(f,state());
    const segment=live&&!f.properties.radiusMeters&&segments.length>1?segments.at(segmentIndex??(f.geometry.type==='Polygon'?-2:-1)):null;
    card.textContent=(segment?'Segment '+segment+' · ':'')+summary;card.hidden=!summary;
    const q=project(p),w=container.clientWidth,h=container.clientHeight;
    card.style.left=Math.max(8,Math.min(w-350,q.x+18))+'px';
    card.style.top=Math.max(80,Math.min(h-165,q.y+26))+'px';
    if(!live)status(summary);
  }
  function paint(g:Feature['geometry'],s:Feature['properties']){
    const w=container.clientWidth,h=container.clientHeight;
    if(canvas.width!==w*2||canvas.height!==h*2){canvas.width=w*2;canvas.height=h*2;}
    ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h);
    ctx.strokeStyle=s.stroke;ctx.fillStyle=s.fill;ctx.lineWidth=widthAt(s,map.getZoom());ctx.setLineDash([7,5]);
    ctx.globalAlpha=.85;
    if(g.type==='Point'){
      const {x,y}=project(g.coordinates);ctx.fillStyle=s.stroke;
      if(s.kind==='text'){ctx.font=s.fontSize+'px Arial';ctx.fillStyle=s.textColor;ctx.fillText(s.text,x,y);}
      else {ctx.beginPath();ctx.arc(x,y,s.kind==='marker'?s.size/2:5,0,7);ctx.fill();}
      return;
    }
    const path=(g.type==='Polygon'?g.coordinates[0]:g.coordinates).map(project);
    ctx.beginPath();for(const q of path)ctx.lineTo(q.x,q.y);
    if(g.type==='Polygon'){ctx.globalAlpha=s.fillOpacity;ctx.fill();}
    ctx.globalAlpha=s.strokeOpacity;ctx.stroke();
    if(s.arrows!=='none'&&path.length>1){
      for(const start of s.arrows==='both'?[true,false]:[s.arrows==='start']){
        const a=path.at(start?1:-2)!,b=path.at(start?0:-1)!;
        ctx.save();ctx.translate(b.x,b.y);ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-14,7);ctx.lineTo(-14,-7);ctx.fillStyle=s.stroke;ctx.fill();ctx.restore();
      }
    }
    ctx.globalAlpha=1;ctx.fillStyle=s.stroke;
    for(const p of points){const a=project(p);ctx.beginPath();ctx.arc(a.x,a.y,4,0,7);ctx.fill();}
  }
  function preview(){
    frame=0;
    const base=extending??style();if(!cursor||!supports()||!base||space)return;
    const p=locate(cursor,mode()==='circle'?points[0]:undefined);
    if(mode()==='marker'&&base.properties.pin&&!touch){
      if(cached!==base){
        ghost.replaceChildren();decorate(ghost,{...base.properties,pin:nextPin(base.properties.pin,state().features)});cached=base;
      }
      const pos=project(p);ghost.hidden=false;
      ghost.style.transform='translate(-50%,'+(pointed(base.properties)?'-100%':'-50%')+') rotate('+base.properties.rotation+'deg)';
      ghost.style.left=pos.x+'px';ghost.style.top=pos.y+'px';return;
    }
    if(mode()==='circle'&&points.length){
      const r=meters(points[0],p);
      if(r>0&&r<=2e6){
        const f=radiusFeature(points[0],r);
        paint(f.geometry,base.properties);show(f,p);return;
      }
      card.hidden=true;
      if(r>2e6){card.hidden=false;card.textContent='Maximum radius 2,000 km';}
      paint({type:'Point',coordinates:points[0]},base.properties);return;
    }
    const g=geometry(p);
    paint(g,base.properties);
    if(g.type!=='Point')show({...base,geometry:g},p);else card.hidden=true;
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(preview);}
  function commit(p:Position){
    try{
      const g=geometry(p);
      const f=extending?{...extending,geometry:g}:newFeature(mode() as FeatureKind,g);
      reset();finish(f);
      if(g.type!=='Point')show(f,p,false);
      if(straight()&&g.type==='LineString'&&checked('Continue'))points=[g.coordinates.at(-1)!];
    }catch(e){status(e instanceof Error?e.message:'Check the drawing.');}
  }
  function click(q:XY,bypass:boolean){
    if(!supports()||space)return;
    alt=bypass;
    const p=locate(q,mode()==='circle'?points[0]:undefined);
    if(mode()==='circle'&&points.length){
      try{
        const f=radiusFeature(points[0],meters(points[0],p),'Circle');
        f.properties.kind='circle';reset();finish(f);show(f,p,false);
      }catch{status('Choose a radius above zero and up to 2,000 km.');}
      return;
    }
    if(['marker','text'].includes(mode())){commit(p);return;}
    if(points.length){
      if(polygon()&&points.length>=3&&p===points[0]){commit(p);return;}
      if(gap(project(points.at(-1)!),project(p))<.1){
        if(points.length>=2&&!polygon())commit(p);
        return;
      }
      if(['line','arrow','rectangle'].includes(mode())){commit(p);return;}
    }
    if(points.length>=1999){status('Finish this path before adding more points.');return;}
    root.dataset.unfinished='true';points.push(p);previous=p;cursor=q;preview();
  }
  map.on('mousemove',e=>{if(!supports()||map.isMoving()||performance.now()<ignoreUntil)return;cursor=e.point;alt=e.originalEvent.altKey;schedule();});
  // Resolve a tap once on touchend. Ignore the browser's compatibility
  // click, including the click after switching to immediate selection.
  let tap:XY|undefined,ignoreUntil=0;
  map.on('touchstart',e=>{
    touch=true;tap=e.points.length===1&&supports()?e.point:undefined;
    if(tap){cursor=tap;schedule();}
    else if(supports())ignoreUntil=performance.now()+650;
  });
  map.on('touchmove',e=>{if(tap&&(e.points.length!==1||gap(e.point,tap)>8))tap=undefined;});
  map.on('touchcancel',()=>{tap=undefined;});
  map.on('touchend',()=>{
    const q=tap;tap=undefined;
    if(!supports())return;
    ignoreUntil=performance.now()+650;
    if(q)click(q,false);
  });
  map.on('dblclick',e=>{if(supports())e.preventDefault();});
  map.on('move',()=>{index=undefined;tag.hidden=true;if(points.length){cursor=project(points.at(-1)!);schedule();}else clear();});
  function restoreCard(){
    if(selection?.properties.center)show(selection,selection.properties.center);
  }
  map.on('moveend',restoreCard);
  container.addEventListener('mouseleave',()=>{if(touch)return;cursor=undefined;clear();restoreCard();});
  container.addEventListener('pointerdown',e=>{touch=e.pointerType!=='mouse';ignoreUntil=0;});
  root.addEventListener('change',e=>{if((e.target as HTMLElement).matches('[data-snap=Continue]')&&root.dataset.unfinished!=='true'){points=[];resume();}
    if((e.target as HTMLElement).matches('[data-snap]')){tag.hidden=true;schedule();}});
  root.addEventListener('keydown',e=>{
    if((e.target as HTMLElement).closest('input,textarea,select,button,summary,dialog'))return;
    if(e.code==='Space'&&supports()){e.preventDefault();space=true;clear();}
    if(e.key==='Enter'&&previous&&points.length>=(polygon()?3:2))commit(previous);
  });
  window.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;schedule();}});
  window.addEventListener('blur',()=>{space=false;});
  function handlesFor(f?:Feature){
    selection=f?.properties.center&&!f.properties.hidden?f:undefined;
    restoreCard();
  }
  function snap(q:XY,exclude:string,bypass:boolean,anchor?:Position,radius?:number){
    alt=bypass;return locate(q,anchor,radius,exclude);
  }
  return {ignoreClick:()=>performance.now()<ignoreUntil,click,reset,supports,show,snap,clear,handlesFor,resume,
    start(f:Feature,extend:boolean){
      if(f.geometry.type!=='LineString')return;
      points=extend?[...f.geometry.coordinates]:[f.geometry.coordinates.at(-1)!];
      extending=extend?f:undefined;previous=points.at(-1);root.dataset.unfinished='true';
      status(extend?'Extending polyline. Double-click to finish.':'Choose the end of the connected line.');
    },
    update(){cached=undefined;index=undefined;schedule();},
    cancel(){if(!points.length)return false;reset();status('Drawing canceled. Tool remains active.');return true;}};
}

import type {Map as Libre} from 'maplibre-gl';
import type {DrawingFeature as Feature} from './model';
import type {XY} from './snap';
import {frame,add,spin,sub,direction,rotatable,normalize,snapAngle} from './transform';
export type TransformDrag={action:string;original:Feature;center:XY;start:XY;frame:ReturnType<typeof frame>;snapped?:number};

export function transformOverlay(map:Libre,root:HTMLElement,host:HTMLElement){
  const panel=document.createElement('div');
  panel.className='transform-layer';host.append(panel);
  panel.innerHTML='<svg width="100%" height="100%" aria-hidden="true"><path/><circle r="3.5"/></svg><output hidden></output>';
  const path=panel.querySelector('path')!,pivot=panel.querySelector('circle')!,output=panel.querySelector('output')!;
  const controls=new Map<string,HTMLButtonElement>();
  for(const key of ['rotate','corner0','corner1','corner2','corner3','edge0','edge1','edge2','edge3']){
    const b=document.createElement('button');b.type='button';b.dataset.transform=key;
    b.title=key==='rotate'?'Rotate object':key.replace('corner','Resize corner ').replace('edge','Resize side ');
    b.setAttribute('aria-label',b.title);b.tabIndex=key==='rotate'?0:-1;
    if(key==='rotate'){
      b.textContent='↻';
      b.onclick=()=>{
        if(root.querySelector<HTMLElement>('#draw-panel')!.hidden)root.querySelector<HTMLElement>('#draw-reopen')!.click();
        root.querySelector<HTMLInputElement>('#object-angle')?.focus();
      };
    }
    panel.append(b);controls.set(key,b);
  }
  let center:XY={x:0,y:0};
  function place(key:string,q:XY,hide=false){
    const b=controls.get(key)!;b.hidden=hide;b.style.left=q.x+'px';b.style.top=q.y+'px';
  }
  function layout(f?:Feature){
    panel.hidden=!f||!rotatable(f);
    if(!f||panel.hidden){output.hidden=true;return;}
    const g=f.geometry,p=f.properties;
    let points:XY[];
    if(g.type==='Point'){
      center=map.project(g.coordinates);
      const w=Math.max(32,p.pin?p.size:(p.text||p.name).length*p.fontSize*.58)+14;
      const h=Math.max(32,p.pin?p.size:p.fontSize)+14;
      points=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([x,y])=>add(center,spin({x:x/2,y:y/2},p.rotation-(p.mapAligned?map.getBearing():0))));
    }else{
      const model=frame(f);
      center=map.project(model.geo(model.pivot));
      points=model.box.map(c=>map.project(model.world(c)));
      // Give a horizontal or vertical line a usable selection area.
      for(const i of [0,1]){
        const a=points[i],b=points[i+1],len=Math.hypot(a.x-b.x,a.y-b.y);
        if(len<36){
          const across=sub(points[(i+3)%4],a);
          const shift=spin({x:(36-len)/2,y:0},direction(across)-90);
          const signed=(b.x-a.x)*shift.x+(b.y-a.y)*shift.y<0?spin(shift,180):shift;
          points=points.map((pt,j)=>(j===i||j===(i+3)%4)?sub(pt,signed):add(pt,signed));
        }
      }
    }
    const fmt=(p:XY)=>p.x+','+p.y;
    pivot.setAttribute('cx',String(center.x));pivot.setAttribute('cy',String(center.y));
    const middle=(i:number)=>({x:(points[i].x+points[(i+1)%4].x)/2,y:(points[i].y+points[(i+1)%4].y)/2});
    const top=middle(0),offset=spin({x:0,y:-48},direction(sub(points[1],points[0]))),grip=add(top,offset);
    place('rotate',grip);
    path.setAttribute('d','M'+points.map(fmt).join('L')+'ZM'+fmt(top)+'L'+fmt(grip));
    points.forEach((v,i)=>{
      place('corner'+i,v);
      const diff=sub(v,points[(i+1)%4]);
      place('edge'+i,middle(i),g.type==='Point'||Math.hypot(diff.x,diff.y)<90);
    });
  }
  function start(action:string,original:Feature,start:XY):TransformDrag{return {action,original,start,center,frame:frame(original)};}
  function change(d:TransformDrag,q:XY,shift:boolean){
    const {original:f,action,frame:model}=d;
    const unproject=(p:XY)=>map.unproject([p.x,p.y]).wrap().toArray() as [number,number];
    if(action==='rotate'){
      const angle=(p:XY)=>direction(f.geometry.type==='Point'?sub(p,d.center):sub(model.project(unproject(p)),model.pivot));
      const raw=f.properties.rotation+angle(q)-angle(d.start);
      const enabled=shift||root.querySelector<HTMLInputElement>('#angle-snap')!.checked;
      const step=Number(root.querySelector<HTMLSelectElement>('#angle-step')!.value);
      d.snapped=enabled?snapAngle(raw,step,d.snapped):undefined;
      const value=d.snapped??normalize(raw);
      output.hidden=false;output.textContent=(d.snapped==null?'Rotation ':'Snapped ')+Number(value.toFixed(1))+'°';
      output.style.left=Math.max(8,Math.min(host.clientWidth-130,q.x+18))+'px';output.style.top=Math.max(8,q.y-36)+'px';
      return model.rotate(value);
    }
    if(f.geometry.type==='Point'){
      const distance=(p:XY)=>Math.hypot(p.x-d.center.x,p.y-d.center.y);
      const ratio=distance(q)/Math.max(1,distance(d.start)),p=f.properties;
      const size=p.pin?{size:Math.max(8,Math.min(64,Math.round(p.size*ratio)))}:{fontSize:Math.max(10,Math.min(96,Math.round(p.fontSize*ratio)))};
      return {...f,properties:{...p,...size}};
    }
    return model.resize(Number(action.at(-1)),action.startsWith('edge'),unproject(q));
  }
  return {layout,start,change,clear(){output.hidden=true;}};
}

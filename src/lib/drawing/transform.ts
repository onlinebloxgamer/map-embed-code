import type {DrawingFeature as Feature,Position} from './model';
import {pointed} from './marker';
import type {XY} from './snap';

const rad=Math.PI/180;
export const normalize=(angle:number)=>((angle%360)+360)%360;
export function rotatable(f:Feature){
  const p=f.properties;
  return !p.locked&&!p.hidden&&!p.center&&(f.geometry.type!=='Point'||p.kind==='text'||(!!p.pin&&!pointed(p)&&p.pin.type!=='dot'));
}
export function snapAngle(raw:number,step:number,last?:number){
  const nearest=Math.round(raw/step)*step;
  const close=(a:number)=>Math.abs(normalize(a-raw+180)-180);
  const threshold=Math.min(3,step*.22);
  if(last!=null&&close(last)<threshold*1.6)return normalize(last);
  return close(nearest)<=threshold?normalize(nearest):undefined;
}
export function spin(p:XY,degrees:number):XY{
  const a=degrees*rad,c=Math.cos(a),s=Math.sin(a);
  return {x:p.x*c-p.y*s,y:p.x*s+p.y*c};
}
export const sub=(p:XY,q:XY)=>({x:p.x-q.x,y:p.y-q.y});
export const add=(p:XY,q:XY)=>({x:p.x+q.x,y:p.y+q.y});
export const direction=(p:XY)=>Math.atan2(p.y,p.x)/rad;
function positions(f:Feature){
  const g=f.geometry;
  return g.type==='Point'?[g.coordinates]:g.type==='LineString'?g.coordinates:g.coordinates.flatMap(r=>r.slice(0,-1));
}
function mapPositions(f:Feature,fn:(p:Position)=>Position):Feature{
  const g=f.geometry;
  if(g.type==='Point')return f;
  return g.type==='LineString'?{...f,geometry:{...g,coordinates:g.coordinates.map(fn)}}:
    {...f,geometry:{...g,coordinates:g.coordinates.map(r=>r.map(fn))}};
}

// Local continuous Web Mercator coordinates in degree-scaled world units, y south.
export function frame(f:Feature){
  const path=positions(f),reference=path[0][0],angle=f.properties.rotation;
  function project([x,y]:Position){
    return {x:x+360*Math.round((reference-x)/360),y:-Math.asinh(Math.tan(Math.max(-85.051129,Math.min(85.051129,y))*rad))/rad};
  }
  function geo(p:XY):Position{
    const y=-Math.atan(Math.sinh(p.y*rad))/rad;
    if(Math.abs(y)>85.051129)throw Error('Transformation outside the Mercator map.');
    return [normalize(p.x+180)-180,y];
  }
  const list=path.map(project);
  const sum=list.reduce(add,{x:0,y:0});
  const pivot={x:sum.x/list.length,y:sum.y/list.length};
  const local=(p:XY)=>spin(sub(p,pivot),-angle);
  const world=(p:XY)=>geo(add(pivot,spin(p,angle)));
  const corners=list.map(local);
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const box=[{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom}];
  function rotate(target:number){
    if(!rotatable(f)||!Number.isFinite(target))throw Error('Select an unlocked, rotatable object.');
    const rotation=normalize(target);
    if(f.geometry.type!=='Point'&&path.some(p=>Math.abs(p[1])>85.051129))throw Error('Rotation outside the Mercator map.');
    if(rotation===normalize(angle))return f;
    const next=mapPositions(f,p=>geo(add(pivot,spin(sub(project(p),pivot),rotation-angle))));
    return {...next,properties:{...f.properties,rotation}};
  }
  function resize(index:number,edge:boolean,target:Position){
    const moving=box[index],fixed=box[(index+2)%4],q=local(project(target));
    const factor=(key:'x'|'y')=>{
      const n=moving[key]-fixed[key];
      if(Math.abs(n)<1e-10||edge&&(index%2===0?key==='x':key==='y'))return 1;
      return Math.max(.01,(q[key]-fixed[key])/n);
    };
    const x=factor('x'),y=factor('y');
    return mapPositions(f,p=>{
      const a=local(project(p));
      return world({x:fixed.x+(a.x-fixed.x)*x,y:fixed.y+(a.y-fixed.y)*y});
    });
  }
  return {pivot,project,geo,box,world,rotate,resize,local};
}
export function resizeRectangle(f:Feature,index:number,edge:boolean,target:Position){
  if(f.geometry.type!=='Polygon')throw Error('Expected rectangle');
  const {local,project,box,resize}=frame(f);
  const p=local(project(f.geometry.coordinates[0][index]));
  const i=box.findIndex(q=>Math.hypot(q.x-p.x,q.y-p.y)<1e-8);
  if(i<0)throw Error('Convert irregular legacy geometry to polygon before resizing.');
  const next=local(project(f.geometry.coordinates[0][index+1]));
  return resize(edge&&Math.hypot(next.x-box[(i+1)%4].x,next.y-box[(i+1)%4].y)>1e-8?(i+3)%4:i,edge,target);
}
export function moveProjected(f:Feature,from:Position,to:Position){
  const {project,geo}=frame(f);
  const delta=sub(project(to),project(from));
  return mapPositions(f,p=>geo(add(project(p),delta)));
}

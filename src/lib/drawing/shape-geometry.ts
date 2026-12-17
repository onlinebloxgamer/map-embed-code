import {moveProjected,resizeRectangle} from './transform';
import type { DrawingFeature as Feature, Position } from './model';
import { radiusFeature } from './geometry';

export type Grip = { kind:'vertex'|'midpoint'|'corner'|'edge'|'center'|'radius'; ring:number; index:number; point:Position };
const wrap=(x:number)=>x>180?x-360:x< -180?x+360:x;
export function circleAt(f:Feature,center:Position,radiusMeters:number):Feature {
  return {...f,geometry:radiusFeature(center,radiusMeters).geometry,properties:{...f.properties,center,radiusMeters}};
}

// A common angular offset preserves axis-aligned rectangles and coordinate deltas.
export function translateShape(f:Feature,from:Position,to:Position):Feature {
  if(f.properties.rotation&&f.geometry.type!=='Point'&&!f.properties.center)return moveProjected(f,from,to);
  const dx=wrap(to[0]-from[0]),dy=to[1]-from[1];
  function move(p:Position):Position {
    const q:Position=[wrap(p[0]+dx),p[1]+dy];
    if(Math.abs(q[1])>90)throw Error('Move the shape away from the pole.');
    return q;
  }
  const g=f.geometry;
  if(f.properties.center)return circleAt(f,move(f.properties.center),f.properties.radiusMeters!);
  if(g.type==='Point')return {...f,geometry:{...g,coordinates:move(g.coordinates)}};
  if(g.type==='LineString')return {...f,geometry:{...g,coordinates:g.coordinates.map(move)}};
  return {...f,geometry:{...g,coordinates:g.coordinates.map(r=>r.map(move))}};
}

export function rectangular(path:Position[]){
  return path.length===5 && path.slice(0,4).every(([x,y],i)=>{
    const a=path[(i+1)%4],b=path[(i+3)%4];
    return (x===a[0]&&y!==a[1]&&y===b[1]&&x!==b[0])||(y===a[1]&&x!==a[0]&&x===b[0]&&y!==b[1]);
  });
}

export function grips(f:Feature,edit:boolean):Grip[]{
  const g=f.geometry,result:Grip[]=[];
  if(f.properties.locked||g.type==='Point')return result;
  if(f.properties.center&&g.type==='Polygon'){
    const ring=g.coordinates[0];
    result.push({kind:'center',ring:0,index:0,point:f.properties.center});
    for(let i=0;i<4;i++)result.push({kind:'radius',ring:0,index:i,point:ring[Math.floor(i*(ring.length-1)/4)]});
    return result;
  }
  if(!edit)return result;
  const rect=f.properties.kind==='rectangle',simple=['line','arrow'].includes(f.properties.kind);
  const paths=g.type==='Polygon'?g.coordinates:[g.coordinates];
  paths.forEach((path,ring)=>{
    const n=path.length-Number(g.type==='Polygon');
    for(let i=0;i<n;i++){
      const p=path[i],q=path[i+1];
      result.push({kind:rect?'corner':'vertex',ring,index:i,point:p});
      if(q&&!simple)result.push({kind:rect?'edge':'midpoint',ring,index:i,point:[wrap(p[0]+wrap(q[0]-p[0])/2),(p[1]+q[1])/2]});
    }
  });
  return result;
}

export function reshape(f:Feature,h:Grip,p:Position,remove=false):Feature {
  const g=f.geometry;
  if(g.type==='Point'||f.properties.center||f.properties.locked)throw Error('Shape cannot be edited.');
  const polygon=g.type==='Polygon',path=polygon?g.coordinates[h.ring]:g.coordinates;
  const next=polygon?path.slice(0,-1):path.slice();
  const i=h.index;
  if(h.kind==='corner'||h.kind==='edge'){
    if(f.properties.rotation||!rectangular(path))return resizeRectangle(f,i,h.kind==='edge',p);
    const a=next[i],b=next[(i+1)%4];
    for(let j=0;j<4;j++){
      const v=next[j];
      next[j]=[v[0]===a[0]&&(h.kind==='corner'||a[0]===b[0])?p[0]:v[0],
        v[1]===a[1]&&(h.kind==='corner'||a[1]===b[1])?p[1]:v[1]];
    }
  }else if(remove)next.splice(i,1);
  else if(h.kind==='midpoint')next.splice(i+1,0,p);
  else next[i]=p;
  const minimum=polygon?3:2;
  if(new Set(next.map(v=>v.join(','))).size<minimum||next.some((v,j)=>{
    const u=next[j+1]??(polygon?next[0]:undefined);return u&&u[0]===v[0]&&u[1]===v[1];
  }))throw Error('Keep at least '+minimum+' distinct vertices and avoid zero-length edges.');
  if(!polygon)return {...f,geometry:{...g,coordinates:next}};
  next.push(next[0]);
  return {...f,geometry:{...g,coordinates:g.coordinates.map((r,j)=>j===h.ring?next:r)}};
}

// Pick against committed coordinates even while MapLibre is rebuilding tiles.
export function pathHit(path:Position[],project:(v:Position)=>{x:number;y:number},
  q:{x:number;y:number},tolerance:number){
  let inside=false,a=project(path[0]);
  for(let i=1;i<path.length;i++){
    const b=project(path[i]),dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.min(1,Math.max(0,((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy||1)));
    if((q.x-a.x-t*dx)**2+(q.y-a.y-t*dy)**2<=tolerance*tolerance)return 'edge';
    if((a.y>q.y)!==(b.y>q.y)&&q.x<a.x+dx*(q.y-a.y)/dy)inside=!inside;
    a=b;
  }
  return inside?'inside':'outside';
}

import { distance } from '@turf/distance';
import { earthRadius } from '@turf/helpers';
import type { Position,DrawingFeature } from './model';
import {gap,type XY,type Hit} from './snap';

export const meters=(a:Position,b:Position)=>distance(a,b,{units:'meters'});
// Spherical direct problem, using the same sphere as Turf.
export function radial(a:Position,b:Position,r:number):Position{
  const k=Math.PI/180,y=a[1]*k,z=b[1]*k,x=(b[0]-a[0])*k;
  const angle=Math.atan2(Math.sin(x)*Math.cos(z),Math.cos(y)*Math.sin(z)-Math.sin(y)*Math.cos(z)*Math.cos(x));
  const t=r/earthRadius;
  const lat=Math.asin(Math.sin(y)*Math.cos(t)+Math.cos(y)*Math.sin(t)*Math.cos(angle));
  const lng=Math.atan2(Math.sin(angle)*Math.sin(t)*Math.cos(y),Math.cos(t)-Math.sin(y)*Math.sin(lat));
  return [((a[0]+lng/k+540)%360)-180,lat/k];
}
export function circleTarget(features:DrawingFeature[],p:Position,q:XY,project:(a:Position)=>XY,
  tolerance:number,enabled:(k:string)=>boolean,last:string,anchor?:Position,movingRadius?:number,exclude?:string){
  let hit:Hit|undefined;
  function offer(kind:string,key:string,position:Position){
    const d=gap(project(position),q);
    const score=d+(kind==='Boundary'?4:0)-(last===key?2:0);
    if(d<=tolerance&&(!hit||score<hit.score))hit={position,kind,key,score};
  }
  for(const f of features){
    const {center:c,radiusMeters:r,hidden}=f.properties;
    if(!c||!r||hidden||f.id===exclude)continue;
    if(enabled('Boundary'))offer('Boundary','b'+f.id,radial(c,p,r));
    if(!enabled('Tangent'))continue;
    if(movingRadius)offer('Tangent','t'+f.id,radial(c,p,r+movingRadius));
    else if(anchor){
      const radius=meters(anchor,c)-r;
      if(radius>0&&radius<=2e6)offer('Tangent','t'+f.id,radial(anchor,p,radius));
    }
  }
  return hit;
}

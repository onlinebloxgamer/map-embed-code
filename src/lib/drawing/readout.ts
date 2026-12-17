import type { DrawingFeature, DrawingProject, Position } from './model';
import { areaFactors, distanceFactors, measurements, continuousGeometry } from './geometry';
import { crossing } from './snap';
export type Units=Pick<DrawingProject,'distanceUnit'|'areaUnit'>;
const symbols={meters:'m',kilometers:'km',feet:'ft',yards:'yd',miles:'mi','square-meters':'m²','square-kilometers':'km²','square-miles':'mi²','square-feet':'ft²',acres:'ac',hectares:'ha'};
const formatter=new Intl.NumberFormat('en',{maximumSignificantDigits:4});
export function invalidRing(ring:Position[]){
  const pts=ring.map(([x,y])=>({x,y}));
  // Sweep by x to avoid testing disjoint pairs.
  const edges=pts.slice(1).map((b,i)=>({i,a:pts[i],b,min:Math.min(pts[i].x,b.x),max:Math.max(pts[i].x,b.x)})).sort((a,b)=>a.min-b.min);
  for(let i=0;i<edges.length;i++){
    const e=edges[i];
    for(let j=i+1;j<edges.length&&edges[j].min<=e.max;j++){
      const f=edges[j],delta=Math.abs(e.i-f.i);
      if(delta!==1&&delta!==edges.length-1&&crossing(e.a,e.b,f.a,f.b))return true;
    }
  }
  return false;
}
export function describe(f:DrawingFeature,u:Units){
  const g=continuousGeometry(f.geometry),m=measurements(f);
  const d=(n:number)=>formatter.format(n/distanceFactors[u.distanceUnit])+' '+symbols[u.distanceUnit];
  const area=formatter.format(m.area/areaFactors[u.areaUnit])+' '+symbols[u.areaUnit];
  const fields:Record<string,string>={};
  if(m.radius){
    fields.Radius=d(m.radius);fields.Diameter=d(m.diameter);fields.Circumference=d(m.circumference);fields.Area=area;
  }else if(g.type==='Polygon'){
    fields.Perimeter=d(m.distance);
    fields.Area=!m.area||g.coordinates.some(invalidRing)?'Check crossing or flat edges':area;
    if(f.properties.kind==='rectangle')fields.Dimensions=d(m.segments[0])+' × '+d(m.segments[1]);
  }else if(g.type==='LineString')fields.Total=d(m.distance);
  const segments=m.segments.map(d);
  const summary=Object.entries(fields).map(([k,v])=>k+' '+v).join(' · ');
  return {fields,segments,summary};
}

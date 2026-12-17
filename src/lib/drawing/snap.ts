import type { DrawingFeature, Position } from './model';
import { continuousGeometry } from './geometry';

export type XY = {x:number;y:number};
export type Projection = {project:(p:Position)=>XY; unproject:(p:XY)=>Position};
export const gap=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
type Target={id:string;key:string;a:XY;b?:XY;position:Position;kind:string};
export type Hit={position:Position;kind:string;key:string;score:number};
const step=48;
const cell=(n:number)=>Math.floor(n/step);
export function crossing(a:XY,b:XY,c:XY,d:XY) {
  const x=b.x-a.x,y=b.y-a.y,u=d.x-c.x,v=d.y-c.y,det=x*v-y*u;
  if(!det)return;
  const t=((c.x-a.x)*v-(c.y-a.y)*u)/det,s=((c.x-a.x)*y-(c.y-a.y)*x)/det;
  if(t>=0&&t<=1&&s>=0&&s<=1)return {x:a.x+t*x,y:a.y+t*y};
}

// Project once per camera or project revision. Very long segments stay in a
// separate bucket so a world-scale import at city zoom cannot exhaust memory.
export class SnapIndex {
  grid=new Map<string,Target[]>();
  long:Target[]=[];
  last='';
  constructor(public view:Projection,features:DrawingFeature[]){
    for(const f of features){
      if(f.properties.hidden)continue;
      const g=continuousGeometry(f.geometry);
      const rings=g.type==='Point'?[[g.coordinates]]:g.type==='LineString'?[g.coordinates]:g.coordinates;
      let n=0;
      const add=(position:Position,kind:string,a:XY,b?:XY)=>{
        const t={id:f.id,key:f.id+':'+n++,position,kind,a,b};
        const count=b?Math.ceil(gap(a,b)/step):0;
        if(count>80){this.long.push(t);return;}
        for(let i=0;i<=count;i++){
          const q=i/(count||1),key=cell(a.x+((b??a).x-a.x)*q)+','+cell(a.y+((b??a).y-a.y)*q);
          if(!this.grid.has(key))this.grid.set(key,[]);
          this.grid.get(key)!.push(t);
        }
      };
      if(f.properties.center){add(f.properties.center,'Center',view.project(f.properties.center));continue;}
      for(const ring of rings){
        let prev:XY|undefined;
        ring.forEach((p,i)=>{
          const a=view.project(p);
          add([p[0]>180?p[0]-360:p[0]<-180?p[0]+360:p[0],p[1]],g.type!=='Polygon'&&(!i||i===ring.length-1)?'Endpoint':'Vertex',a);
          if(prev)add(p,'Edge',prev,a);
          prev=a;
        });
      }
    }
  }
  find(q:XY,tolerance:number,enabled:(k:string)=>boolean,exclude?:string){
    let best:Hit|undefined;
    const offer=(kind:string,key:string,a:XY,position?:Position)=>{
      if(!enabled(kind))return;
      const dist=gap(q,a);
      if(dist>tolerance)return;
      const score=dist+(kind==='Edge'?5:kind==='Midpoint'||kind==='Intersection'?2:0)-(key===this.last?2:0);
      if(!best||score<best.score)best={position:position??this.view.unproject(a),score,key,kind};
    };
    const nearby=new Set(this.long);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      for(const t of this.grid.get((cell(q.x)+i)+','+(cell(q.y)+j))??[])nearby.add(t);
    const edges:Target[]=[];
    for(const t of nearby){
      if(t.id===exclude)continue;
      const {a,b,key}=t;
      if(!b){offer(t.kind,key,a,t.position);continue;}
      const x=b.x-a.x,y=b.y-a.y;
      const r=Math.max(0,Math.min(1,((q.x-a.x)*x+(q.y-a.y)*y)/(x*x+y*y||1)));
      const foot={x:a.x+x*r,y:a.y+y*r};
      if(gap(q,foot)>tolerance)continue;
      offer('Edge',key,foot);
      offer('Midpoint','m'+key,{x:a.x+x/2,y:a.y+y/2});
      if(enabled('Intersection')&&edges.length<32){
        for(const other of edges){
          if(other.id===t.id)continue;
          const p=crossing(a,b,other.a,other.b!);
          if(p)offer('Intersection',key+'|'+other.key,p);
        }
        edges.push(t);
      }
    }
    this.last=best?.key??'';
    return best;
  }
}

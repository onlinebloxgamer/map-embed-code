import type { Map as Libre } from 'maplibre-gl';
import type { DrawingFeature as Feature,Position } from './model';
import {continuousGeometry} from './geometry';
import {describe,type Units} from './readout';

export function widthAt(p:Feature['properties'],zoom:number){
  return p.scaleZoom==null?p.strokeWidth:Math.min(64,Math.max(1,p.strokeWidth*2**(zoom-p.scaleZoom)));
}
export function labels(features:Feature[],units:Units){
  const result:{position:Position;text:string}[]=[];
  for(const f of features){
    const keys=f.properties.labels;
    if(f.properties.hidden||!keys?.length)continue;
    const g=continuousGeometry(f.geometry);
    if(g.type==='Point')continue;
    const path=g.type==='Polygon'?g.coordinates[0]:g.coordinates;
    const {fields,segments}=describe(f,units);
    const middle=(i:number):Position=>[(path[i][0]+path[i+1][0])/2,(path[i][1]+path[i+1][1])/2];
    const position=f.properties.center??middle(Math.floor((path.length-2)/2));
    if(keys.includes('Center')&&f.properties.center)result.push({position,text:''});
    if(keys.includes('Segments'))path.slice(1).forEach((_,i)=>result.push({position:middle(i),text:segments[i]}));
    const text=Object.entries(fields).filter(([k])=>keys.some(key=>key===k)).map(([k,v])=>k+' '+v).join(' · ');
    if(text)result.push({position,text});
  }
  return result;
}
export function paintLabels(ctx:CanvasRenderingContext2D,map:Libre,items:ReturnType<typeof labels>,scale=1){
  ctx.save();ctx.font='500 '+Math.max(11,12*scale)+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  const occupied=new Set<string>();
  for(const {position,text} of items){
    const {x,y}=map.project(position);
    if(!text){ctx.beginPath();ctx.arc(x,y,4*scale,0,7);ctx.fillStyle='#171717';ctx.fill();ctx.strokeStyle='white';ctx.stroke();continue;}
    const cell=Math.round(x/55)+','+Math.round(y/24);
    if(occupied.has(cell))continue;
    occupied.add(cell);
    const width=Math.min(ctx.measureText(text).width+14,ctx.canvas.width/2);
    ctx.fillStyle='#ffffffef';ctx.beginPath();ctx.roundRect(x-width/2,y-32,width,22,5);ctx.fill();
    ctx.fillStyle='#171717';ctx.fillText(text,x,y-21,width-10);
  }
  ctx.restore();
}
export function labelOverlay(map:Libre){
  let items:ReturnType<typeof labels>=[];
  const canvas=document.createElement('canvas');canvas.className='measure-labels';
  Object.assign(canvas.style,{position:'absolute',inset:'0',pointerEvents:'none',width:'100%',height:'100%'});
  const redraw=()=>{
    if(!items.length)return;
    const w=map.getContainer().clientWidth,h=map.getContainer().clientHeight;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const ctx=canvas.getContext('2d')!;ctx.clearRect(0,0,w,h);paintLabels(ctx,map,items);
  };
  map.on('move',redraw);map.on('resize',redraw);
  return (features:Feature[],units:Units)=>{
    items=labels(features,units);
    if(items.length){map.getContainer().append(canvas);redraw();}else canvas.remove();
  };
}

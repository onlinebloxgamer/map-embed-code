import type { DrawingFeature } from './model';
type Props=DrawingFeature['properties'];
export type Pin=NonNullable<Props['pin']>;
export function pinDefaults():Pin{
  return {type:'classic',id:'star',ink:'#ffffff',outline:'#ffffff',border:1,value:1,auto:true,caption:'',side:'above',visible:true,badge:true};
}
export const pointed=(p:Props)=>!!p.pin&&['classic','symbol','number','letter'].includes(p.pin.type);
export function letters(n:number){
  let result='';
  while(n>0){n--;result=String.fromCharCode(65+n%26)+result;n=Math.floor(n/26);}
  return result;
}
export function nextPin(pin:Pin,features:DrawingFeature[]){
  if(!pin.auto||!['number','letter'].includes(pin.type))return {...pin};
  const value=Math.max(pin.value,...features.map(f=>f.properties.pin?.type===pin.type?f.properties.pin.value+1:1));
  if(value>99999)throw Error('Choose a smaller manual marker number.');
  return {...pin,value};
}
const svg=(body:string)=>'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 48 48">'+body+'</svg>');
const cache=new Map<string,Promise<string>>();
export function artwork(p:Props){
  const m=p.pin!;
  const key=[m.id,m.type,m.ink,m.border,m.outline,m.value,p.stroke].join(':');
  if(!cache.has(key)){
    if(cache.size>=400)cache.delete(cache.keys().next().value!);
    cache.set(key,makeArt(p,m));
  }
  return cache.get(key)!;
}
async function makeArt(p:Props,m:Pin){
  if(m.type==='flag'&&/^flag-[a-z]{2}$/.test(m.id))return '/drawing-flags/'+m.id.slice(5)+'.svg';
  const style='fill="'+p.stroke+'" stroke="'+m.outline+'" stroke-width="'+m.border+'" stroke-linejoin="round"';
  if(m.type==='dot')return svg('<circle cx="24" cy="24" r="20" '+style+'/>');
  let art=pointed(p)?'<path '+style+' d="M24 47.5C21 43 6 30 6 20a18 18 0 1 1 36 0C42 30 27 43 24 47.5Z"/>':'';
  if(m.type==='classic')art+='<circle cx="24" cy="20" r="7" fill="'+m.ink+'"/>';
  else if(m.type==='letter'||m.type==='number'){
    const value=m.type==='letter'?letters(m.value):String(m.value);
    art+='<text x="24" y="20" dy=".35em" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" fill="'+m.ink+'" font-size="'+Math.min(22,46/value.length)+'">'+value+'</text>';
  }else{
    const {default:paths}=await import('./marker-paths.json');
    const d=Object.hasOwn(paths,m.id)?paths[m.id as keyof typeof paths]:paths.star;
    art+='<path fill="'+(pointed(p)?m.ink:p.stroke)+'" transform="'+(pointed(p)?'translate(12 8)':'scale(2)')+'" d="'+d+'"/>';
  }
  return svg(art);
}
export function markerImage(p:Props,size=p.size){
  const img=document.createElement('img');if(size===30)img.loading='lazy';img.width=img.height=size;img.alt='';img.draggable=false;
  img.style.cssText='display:block;max-width:none;pointer-events:none;opacity:'+p.strokeOpacity;
  // Keep the location visible if a flag or the optional symbol chunk fails.
  const fallback=()=>{
    img.onerror=null;
    img.src=svg('<circle cx="24" cy="24" r="18" fill="'+p.stroke+'" stroke="white" stroke-width="3"/>');
  };
  img.onerror=fallback;
  void artwork(p).then(url=>img.src=url,fallback);
  return img;
}
export function decorate(button:HTMLElement,p:Props){
  const m=p.pin!,s=p.size;
  button.style.cssText+=';width:'+s+'px;height:'+s+'px;border:0!important;background:transparent!important;padding:0!important;min-height:0!important;min-width:0!important;overflow:visible;box-shadow:none;line-height:1;display:block';
  const img=markerImage(p);img.style.filter='drop-shadow(0 1px 2px #0004)';button.append(img);
  if(m.caption&&m.visible){
    const label=document.createElement('span');label.textContent=m.caption;
    const side={above:'bottom:105%;left:50%;transform:translateX(-50%)',below:'top:105%;left:50%;transform:translateX(-50%)',left:'right:105%;top:50%;transform:translateY(-50%)',right:'left:105%;top:50%;transform:translateY(-50%)'}[m.side];
    label.style.cssText='position:absolute;pointer-events:none;white-space:nowrap;font:500 '+p.fontSize+'px Arial;color:'+p.textColor+';padding:3px 5px;border-radius:4px;'+(m.badge?'background:'+p.background+';':'text-shadow:0 0 3px white;')+side;
    button.append(label);
  }
}
export async function paintPin(ctx:CanvasRenderingContext2D,p:Props,scale:number,legend=false){
  const img=new Image();img.src=await artwork(p);await img.decode();
  const m=p.pin!,s=legend?20:p.size*scale,y=legend?-s/2:pointed(p)?-s:-s/2;
  ctx.save();ctx.globalAlpha=p.strokeOpacity;
  const h=m.type==='flag'?s*.75:s;
  ctx.drawImage(img,-s/2,y+(s-h)/2,s,h);ctx.restore();
  if(legend||!m.caption||!m.visible)return;
  ctx.save();ctx.font='500 '+p.fontSize*scale+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(m.caption).width+10*scale,height=(p.fontSize+6)*scale;
  const x=(m.side==='left'?-1:m.side==='right'?1:0)*(w/2+s*.55);
  const cy=y+s/2+(m.side==='above'?-1:m.side==='below'?1:0)*(height/2+s*.55);
  if(m.badge){ctx.fillStyle=p.background;ctx.fillRect(x-w/2,cy-height/2,w,height);}
  else{ctx.strokeStyle='white';ctx.lineWidth=2*scale;ctx.strokeText(m.caption,x,cy);}
  ctx.fillStyle=p.textColor;ctx.fillText(m.caption,x,cy);ctx.restore();
}

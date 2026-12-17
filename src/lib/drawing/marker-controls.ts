import {markerImage,pinDefaults,letters,type Pin} from './marker';
import type {DrawingFeature} from './model';
type Props=DrawingFeature['properties'];

export function pinFromForm(data:FormData){
  const base=pinDefaults();
  for(const key of Object.keys(base) as (keyof Pin)[]){
    const name='pin-'+key;
    if(typeof base[key]==='boolean')Object.assign(base,{[key]:data.has(name)});
    else if(data.has(name))Object.assign(base,{[key]:typeof base[key]==='number'?Number(data.get(name)):data.get(name)});
  }
  return base;
}
export function markerControls(container:HTMLElement,p:Props,defaults:boolean){
  const pane=document.createElement('fieldset');pane.className='draw-property-section pin-controls';pane.disabled=p.locked;
  const pin=p.pin??pinDefaults();
  pane.innerHTML='<legend>Marker style</legend><div class="pin-preview"></div><label>Presentation<select name="pin-type"></select></label><input type="hidden" name="pin-id"><button class="choose-symbol" type="button"></button><div class="pin-sequence"><label>Value<input type="number" name="pin-value" min="1" max="99999"></label><label><input type="checkbox" role="switch" name="pin-auto"> Automatic sequence</label><button type="button" id="renumber-pins">Renumber group from here</button></div><div class="pin-interior"><label>Inner color<input type="color" name="pin-ink"></label><label>Outline<input type="color" name="pin-outline"></label><label>Border width<input type="number" min="0" max="5" name="pin-border"></label></div><label>Label<input name="pin-caption" maxlength="80" placeholder="Optional map label"></label><div class="pin-caption"><label>Position<select name="pin-side"><option>above</option><option>below</option><option>left</option><option>right</option></select></label><label><input type="checkbox" role="switch" name="pin-visible"> Show label</label><label><input type="checkbox" role="switch" name="pin-badge"> Label background</label></div>';
  const type=pane.querySelector('select')!;
  for(const [value,label] of Object.entries({classic:'Classic location pin',symbol:'Symbol pin',standalone:'Standalone symbol',number:'Numbered pin',letter:'Alphabetical pin',landmark:'Landmark',flag:'Country flag',dot:'Minimal dot'}))type.add(new Option(label,value));
  const field=(key:string)=>pane.querySelector<HTMLInputElement>('[name=pin-'+key+']')!;
  for(const [key,value] of Object.entries(pin)){
    if(typeof value==='boolean')field(key).checked=value;else field(key).value=String(value);
  }
  const chooser=pane.querySelector<HTMLButtonElement>('.choose-symbol')!;
  const id=field('id');
  function adapt(){
    if(type.value==='flag'){if(!id.value.startsWith('flag-'))id.value='flag-un';}
    else if(type.value==='landmark'){if(!['taj-mahal','india-gate','eiffel-tower','big-ben','fuji','giza','burj-khalifa','golden-gate','petronas'].includes(id.value))id.value='taj-mahal';}
    else if(id.value.startsWith('flag-'))id.value='star';
  }
  type.onchange=adapt;
  const renumber=pane.querySelector<HTMLButtonElement>('#renumber-pins')!;
  renumber.onclick=()=>container.dispatchEvent(new CustomEvent('renumber',{bubbles:true}));
  chooser.onclick=async()=>{
    const {chooseIcon}=await import('./icon-picker');
    chooseIcon(chooser,{...p,pin:{...pin,type:type.value as Pin['type'],id:id.value}},(key,kind)=>{
      type.value=kind;id.value=key;type.dispatchEvent(new Event('change',{bubbles:true}));
    });
  };
  container.append(pane);
  function refresh(props:Props){
    if(!props.pin)return;
    const m=props.pin;
    const numbered=m.type==='number'||m.type==='letter',pinShape=numbered||m.type==='classic'||m.type==='symbol';
    const toggle=(selector:string,visible:boolean)=>{pane.querySelector<HTMLElement>(selector)!.hidden=!visible;};
    toggle('.pin-interior',pinShape||m.type==='dot');
    field('ink').parentElement!.hidden=!pinShape;
    toggle('.pin-sequence',numbered);
    field('auto').parentElement!.hidden=!defaults;
    renumber.hidden=defaults;
    toggle('.pin-caption',!!m.caption);
    const preview=pane.querySelector<HTMLElement>('.pin-preview')!;
    preview.replaceChildren(markerImage(props));
    chooser.replaceChildren(markerImage(props,30),document.createTextNode((m.type==='letter'?letters(m.value):numbered?m.value:m.type==='classic'?'Location pin':m.type==='dot'?'Dot':m.id.replaceAll('-',' '))+' · Choose icon  ›'));
    for(const k of ['stroke','textColor','fontSize','background']){
      const control=container.querySelector<HTMLElement>('[name='+k+']');
      const parent=control?.closest<HTMLElement>('.draw-color,.draw-slider-row');
      if(!parent)continue;
      parent.hidden=k==='stroke'?m.type==='flag':!m.caption||(k==='background'&&!m.badge);
      const hint=container.querySelector<HTMLElement>('[data-hint='+k+']');if(hint)hint.hidden=parent.hidden;
      if(k==='fontSize'&&parent.nextElementSibling)(parent.nextElementSibling as HTMLElement).hidden=parent.hidden;
    }
  }
  container.addEventListener('pin-preview',e=>refresh((e as CustomEvent).detail),{signal:controller(container).signal});
  refresh(p);
}
const controllers=new WeakMap<HTMLElement,AbortController>();
function controller(el:HTMLElement){
  controllers.get(el)?.abort();const next=new AbortController();controllers.set(el,next);return next;
}

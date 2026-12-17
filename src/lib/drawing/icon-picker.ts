import index from './marker-index.json';
import { markerImage,pinDefaults,type Pin } from './marker';
import type { DrawingFeature } from './model';
const original=['station','pharmacy','museum'];
export const registry=index.map(([id,name,category,keywords])=>{
  const flag=category==='Country flags',land=category==='Landmarks',own=land||original.includes(id);
  return {id,name,category,keywords,source:flag?'flag-icons':own?'Original':'Pictogrammers',license:flag?'MIT':own?'Project':'Pictogrammers Free License',recolor:!flag,render:flag?'flag':land?'landmark':'symbol'} as const;
});
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function matches(entry:typeof registry[number],q:string){
  const haystack=norm([entry.name,entry.category,entry.keywords].join(' '));
  return norm(q.trim()).split(/\s+/).every(word=>haystack.includes(word));
}
function read(key:string):string[]{
  try{const data=JSON.parse(localStorage.getItem('draw.icons.'+key)??'[]');return Array.isArray(data)?data.filter(id=>typeof id==='string'):[];}catch{return [];}
}
function write(key:string,ids:string[]){try{localStorage.setItem('draw.icons.'+key,JSON.stringify(ids));}catch{/* Storage disabled */}}
export function chooseIcon(opener:HTMLElement,p:DrawingFeature['properties'],select:(id:string,type:Pin['type'])=>void){
  const dialog=document.createElement('dialog');dialog.className='icon-browser';dialog.setAttribute('aria-labelledby','library-title');
  dialog.innerHTML='<header><h2 id="library-title">Choose icon</h2><button type="button" aria-label="Close icon picker">✕</button></header><input type="search" aria-label="Search icons" placeholder="Search icons, landmarks or countries" autofocus><nav aria-label="Icon categories"></nav><div class="icon-info"><span></span><output></output><button type="button" hidden>Clear recent</button></div><div class="icon-results"></div>';
  document.body.append(dialog);
  const search=dialog.querySelector('input')!,nav=dialog.querySelector('nav')!,grid=dialog.querySelector<HTMLElement>('.icon-results')!;
  const clear=dialog.querySelector<HTMLButtonElement>('.icon-info button')!;
  let category='All',favorites=read('favorites'),recent=read('recent');
  const current=p.pin?.type==='classic'?'map-marker':p.pin?.type==='dot'?'circle':p.pin?.id;
  const previewLabel=dialog.querySelector('span')!;
  previewLabel.append(markerImage(p,30));
  function image(entry:typeof registry[number]){
    return markerImage({...p,stroke:'#20324c',strokeOpacity:1,pin:{...pinDefaults(),type:entry.render==='symbol'?'standalone':entry.render,id:entry.id}},30);
  }
  const chosen=registry.find(x=>x.id===current);
  if(chosen)previewLabel.append(p.pin?.type==='number'?'Numbered pin':p.pin?.type==='letter'?'Alphabetical pin':chosen.name);
  for(const name of ['All','Recent','Favorites',...new Set(registry.map(e=>e.category))]){
    const tab=document.createElement('button');tab.type='button';tab.textContent=name;
    tab.onclick=()=>{category=name;render();};nav.append(tab);
  }
  function render(){
    nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(category===b.textContent)));
    const found=registry.filter(e=>matches(e,search.value));
    const ordered=(ids:string[])=>ids.flatMap(id=>found.filter(e=>e.id===id));
    const results=category==='All'?found:category==='Recent'?ordered(recent):category==='Favorites'?ordered(favorites):found.filter(e=>e.category===category);
    clear.hidden=category!=='Recent'||!recent.length;
    dialog.querySelector('output')!.textContent=results.length+' icons';
    grid.replaceChildren();grid.scrollTop=0;
    if(!results.length)grid.textContent=category==='Favorites'?'Use the star on an icon to save it here.':'No icons found. Try another search or choose All.';
    function section(name:string,entries:typeof registry){
      if(!entries.length)return;
      const h=document.createElement('h3');h.textContent=name;grid.append(h);
      for(const entry of entries){
        const {id}=entry,box=document.createElement('div'),tile=document.createElement('button'),star=document.createElement('button');
        const saved=favorites.includes(id);
        tile.type=star.type='button';box.className='icon-tile';tile.dataset.icon=id;tile.title=entry.name;
        tile.setAttribute('aria-pressed',String(id===current));tile.append(image(entry),entry.name);
        star.setAttribute('aria-label',(saved?'Remove from favorites ':'Favorite ')+entry.name);
        star.textContent=saved?'★':'☆';star.setAttribute('aria-pressed',String(saved));
        star.onclick=()=>{
          favorites=saved?favorites.filter(k=>k!==id):[id,...favorites];write('favorites',favorites);
          render();(grid.querySelector<HTMLButtonElement>('[data-icon="'+id+'"] + button')??search).focus();
        };
        tile.onclick=()=>{
          write('recent',[id,...recent.filter(k=>k!==id)].slice(0,12));
          dialog.close();select(id,entry.render==='symbol'&&p.pin?.type==='standalone'?'standalone':entry.render);
        };
        box.append(tile,star);grid.append(box);
      }
    }
    if(category==='All'){
      if(!search.value)section('Recently used',ordered(recent));
      for(const name of new Set(results.map(e=>e.category)))section(name,results.filter(e=>e.category===name));
    }else section(category,results);
  }
  clear.onclick=()=>{recent=[];write('recent',[]);render();};
  search.oninput=render;dialog.querySelector('button')!.onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();if(opener.isConnected)opener.focus({preventScroll:true});};
  render();dialog.showModal();search.focus();
}

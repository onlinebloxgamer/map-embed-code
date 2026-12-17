export const iconPaths: Record<string,string> = {
 pan:'M8 13V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v7-5a2 2 0 0 1 4 0v9c0 5-3 7-7 7-3 0-5-2-7-5l-3-4a2 2 0 0 1 3-2l2 2',
 select:'m5 3 14 9-7 1-3 7Z', freehand:'m4 16 12-12 4 4L8 20H4Zm10-10 4 4', highlighter:'m6 14 8-10 6 5-9 9Zm0 0-2 5 5-1M3 22h14',
 line:'M5 19 19 5M3 17l4 4M17 3l4 4', polyline:'m3 18 6-11 7 9 5-13M1 16h4v4H1ZM7 5h4v4H7ZM14 14h4v4h-4Z', arrow:'M4 20 20 4M9 4h11v11', polygon:'m5 4 13-1 4 10-9 8-11-8Z', rectangle:'M3 5h18v14H3Z', circle:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', radius:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 12l6-6M10 12h4M12 10v4',
 marker:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0', text:'M4 5V3h16v2M12 3v18M8 21h8', distance:'m3 16 13-13 5 5L8 21ZM7 12l3 3M11 8l3 3M15 4l3 3', area:'M3 3h18v18H3ZM3 15 15 3M3 21 21 3M9 21 21 9', eraser:'m3 14 10-11 8 8-9 10H9Zm5-5 8 8M12 21h9',
 search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1 5 6 6', undo:'M9 4 3 10l6 6M3 10h12a6 6 0 0 1 0 12', redo:'m15 4 6 6-6 6M21 10H9a6 6 0 0 0 0 12', trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7', save:'M4 3h13l4 4v14H3V3ZM7 3v6h10V3M7 21v-8h10v8', import:'M12 16V3m-5 5 5-5 5 5M4 14v7h16v-7', download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5', share:'m8 11 9-6M8 13l9 6M8 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M22 4a3 3 0 1 1-6 0 3 3 0 0 1 6 0M22 20a3 3 0 1 1-6 0 3 3 0 0 1 6 0', code:'m8 5-7 7 7 7m8-14 7 7-7 7', more:'M4 11h2v2H4Zm7 0h2v2h-2Zm7 0h2v2h-2Z', chevron:'m7 10 5 5 5-5', close:'m6 6 12 12M6 18 18 6', layers:'m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5', legend:'M3 4h3v3H3ZM10 5h11M3 11h3v3H3ZM10 12h11M3 18h3v3H3ZM10 19h11', location:'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0', fit:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6', settings:'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6M9 15v6', fullscreen:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
 eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', lock:'M6 10h12v11H6ZM8 10V6a4 4 0 0 1 8 0v4', unlock:'M6 10h12v11H6ZM8 10V6a4 4 0 0 1 8 0',
};
export function drawingIcon(name: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  for (const [key,value] of Object.entries({ width:'18',height:'18',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true' })) svg.setAttribute(key,value);
  const path = document.createElementNS(ns,'path'); path.setAttribute('d',iconPaths[name] ?? iconPaths.polygon); svg.append(path); return svg;
}

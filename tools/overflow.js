// Paste into the browser console: lists every piece of text that leaves the frame it sits in, as [frame, text, px sideways, px up or down].
// The numerals on the lesson cards sit on their frame on purpose.
console.table((()=>{ // text that leaves the frame it sits in: every text run against the padding box of its nearest framed ancestor, and against anything that clips it
 const out=[],seen=new Set(),W=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=W.nextNode()){const t=n.textContent.trim();if(!t)continue;const p=n.parentElement;if(!p||!p.checkVisibility({visibilityProperty:true,opacityProperty:true}))continue;
  const r=document.createRange();r.selectNodeContents(n);const b=r.getBoundingClientRect();if(!b.width||b.bottom<0||b.top>innerHeight||b.right<0||b.left>innerWidth)continue;
  let e=p,scroll=false;for(;e&&e!==document.body;e=e.parentElement){const s=getComputedStyle(e);if(/auto|scroll/.test(s.overflowY+s.overflowX)&&(e.scrollHeight>e.clientHeight+1))scroll=true;
   const framed=(s.borderImageSource!=='none')||(/ui\/(plaque|btn|parchment|vellum|cartouche)/.test(s.backgroundImage));if(!framed)continue;const f=e.getBoundingClientRect(),z=f.width/(e.offsetWidth||f.width);
   const bi=s.borderImageSource!=='none',L=bi?parseFloat(s.borderLeftWidth)*z*.6:4,T=bi?parseFloat(s.borderTopWidth)*z*.4:0;
   const dx=Math.max(f.left+L-b.left,b.right-(f.right-L)),dy=scroll?0:Math.max(f.top+T-b.top,b.bottom-(f.bottom-T));
   if(dx>1.5||dy>2){const k=(e.className||e.id||e.tagName)+'|'+t.slice(0,40);if(!seen.has(k)){seen.add(k);out.push([String(e.className||e.id).slice(0,40),t.slice(0,46),Math.round(dx),Math.round(dy)])}}break}
 }return out})());

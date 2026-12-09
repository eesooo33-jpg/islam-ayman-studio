// Islam Ayman Studio — Arabic / English for the whole app.
// Arabic is the original. In English the page turns left-to-right and every Arabic text on screen (now or added later)
// is replaced from i18n-en.js. Song names, artists and anything you typed are left as they are.
(function(){
  const get=()=>{ try{ return localStorage.getItem('ia_lang')||'ar'; }catch(e){ return 'ar'; } };
  const LANG=window.LANG={cur:get()};
  const AR=/[؀-ۿ]/;
  window.setLang=function(l){ try{ localStorage.setItem('ia_lang',l); }catch(e){}
    try{ if(window.SETTINGS){ SETTINGS.lang=l; if(window.djApp&&djApp.store) djApp.store.set('settings',SETTINGS); } }catch(e){}
    setTimeout(()=>location.reload(),250); };
  // the language button in the header
  function langButton(){
    const h=document.querySelector('header'); if(!h||document.getElementById('lang-btn')) return;
    const b=document.createElement('button'); b.id='lang-btn'; b.className='lang-btn'; b.type='button';
    b.textContent=LANG.cur==='en'?'عربي':'English'; b.title=LANG.cur==='en'?'خلّي البرنامج عربي':'Switch the app to English';
    b.onclick=()=>setLang(LANG.cur==='en'?'ar':'en'); h.appendChild(b);
  }
  const st=document.createElement('style'); st.textContent=`
    .lang-btn{margin-inline-start:auto;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);color:#fff;border-radius:999px;padding:7px 16px;font:700 13px/1 inherit;cursor:pointer;backdrop-filter:blur(10px)}
    .lang-btn:hover{background:rgba(255,255,255,.14)}
    html[dir=ltr] #side{right:auto;left:12px}
    html[dir=ltr] body.has-side main,html[dir=ltr] body.has-side footer{padding-right:22px;padding-left:96px}
    @media (min-width:1100px){html[dir=ltr] body.has-side main,html[dir=ltr] body.has-side footer{padding-left:262px;padding-right:22px}html[dir=ltr] #side button{text-align:left}}
    @media (max-width:820px){html[dir=ltr] #side{left:10px;right:10px}html[dir=ltr] body.has-side main{padding-left:22px}}
    html[dir=ltr] .ask-btns .btn{text-align:left} html[dir=ltr] .module{text-align:center}
    html[dir=ltr] .hero-sub{direction:ltr;text-align:center} html[dir=ltr] .ld-box{direction:ltr;text-align:left}`;
  document.head.appendChild(st);
  langButton();
  if(LANG.cur!=='en') return;

  /* ---------- English ---------- */
  document.documentElement.lang='en'; document.documentElement.dir='ltr';
  const D=window.I18N_EN||{};
  const LONG=Object.keys(D).filter(k=>k.length>=6&&/\s/.test(k)).sort((a,b)=>b.length-a.length);
  function tr(s){
    if(!s||!AR.test(s)) return s;
    const t=s.trim(), n=t.replace(/\s+/g,' ');
    if(D[n]!=null) return s.replace(t,D[n]);
    let out=s;
    for(const k of LONG){ if(out.indexOf(k)>=0){ out=out.split(k).join(D[k]); if(!AR.test(out)) break; } }
    // short words between symbols/numbers: "12 أغنية", "· مفتوح"
    if(AR.test(out)) out=out.replace(/[؀-ۿ][؀-ۿً-ْـّ]*(?:\s+[؀-ۿ][؀-ۿً-ْـّ]*)*/g,m=>D[m]!=null?D[m]:m);
    return out;
  }
  window.tr=tr;
  // song names, artists, wedding names… are in "latin" cells or typed by you: never translated
  const SKIP=n=>{ for(let e=n.parentElement;e;e=e.parentElement){ if(e.tagName==='SCRIPT'||e.tagName==='STYLE'||e.tagName==='TEXTAREA') return true;
    if(e.classList&&(e.classList.contains('latin')||e.classList.contains('no-tr'))&&!e.classList.contains('btn')) return true; } return false; };
  const ATTRS=['placeholder','title','aria-label'];
  function walk(root){
    if(root.nodeType===3){ if(AR.test(root.nodeValue)&&!SKIP(root)){ const v=tr(root.nodeValue); if(v!==root.nodeValue) root.nodeValue=v; } return; }
    if(root.nodeType!==1) return;
    for(const a of ATTRS){ const v=root.getAttribute&&root.getAttribute(a); if(v&&AR.test(v)) root.setAttribute(a,tr(v)); }
    if(root.tagName==='SCRIPT'||root.tagName==='STYLE'||root.tagName==='TEXTAREA') return;
    const it=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT); let n;
    while((n=it.nextNode())){
      if(n.nodeType===3){ if(AR.test(n.nodeValue)&&!SKIP(n)){ const v=tr(n.nodeValue); if(v!==n.nodeValue) n.nodeValue=v; } }
      else for(const a of ATTRS){ const v=n.getAttribute(a); if(v&&AR.test(v)) n.setAttribute(a,tr(v)); }
    }
  }
  walk(document.body); document.title=tr(document.title);
  new MutationObserver(ms=>{ for(const m of ms){
    if(m.type==='characterData') walk(m.target);
    else if(m.type==='attributes') walk(m.target);
    else for(const n of m.addedNodes) walk(n); } })
    .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
  // pop-up messages and dates in English too
  const A=window.alert.bind(window), C=window.confirm.bind(window), P=window.prompt.bind(window);
  window.alert=m=>A(tr(String(m))); window.confirm=m=>C(tr(String(m))); window.prompt=(m,d)=>P(tr(String(m)),d);
  for(const f of ['toLocaleDateString','toLocaleTimeString','toLocaleString']){ const o=Date.prototype[f];
    Date.prototype[f]=function(loc,opt){ return o.call(this,(loc==='ar-EG'||loc==='ar')?'en-GB':loc,opt); }; }
  const NO=Number.prototype.toLocaleString; Number.prototype.toLocaleString=function(loc,opt){ return NO.call(this,(loc==='ar-EG'||loc==='ar')?'en-US':loc,opt); };
})();

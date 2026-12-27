(() => {
  const root = document.documentElement;
  const key = "velenka-frame-v2";
  const choices = {auto:"自動",noble:"貴族",merchant:"富戶",poor:"貧民",official:"官戶",law:"法戶",army:"軍戶",incense:"香戶",artist:"藝戶",town:"平民",hill:"山民",elite:"菁英",off:"沒階層"};
  const skinBase = {law:"enforcer",town:"common",noble:"noble",elite:"elite",official:"official",incense:"incense",army:"army",hill:"hill",poor:"poor",merchant:"merchant",artist:"artist"};
  function currentMode() {
    const query = new URLSearchParams(location.search).get("frame");
    if (query === "off" || query === "auto") return query;
    try { if (localStorage.getItem(key) === "off") return "off"; } catch {}
    return "auto";
  }
  let mode = currentMode();
  function ownEstate() {
    const origin = (window.velenkaProfile?.origin || "").replace(/\s/g, "");
    const style = origin || root.dataset.skin || "";
    const aliases = {official:"official",minister:"official","官戶":"official","官户":"official","官員":"official",incense:"incense","香戶":"incense","香户":"incense",artist:"artist","藝戶":"artist","艺户":"artist",town:"town",common:"town","平民":"town",hill:"hill","山民":"hill",elite:"elite","菁英":"elite","精英":"elite",noble:"noble","貴族":"noble",merchant:"merchant",wealthy:"merchant",rich:"merchant","富戶":"merchant","富人":"merchant","富户":"merchant",poor:"poor","貧民":"poor","贫民":"poor",law:"law",enforcer:"law","法戶":"law","法户":"law","執法隊":"law","執法":"law",army:"army","軍戶":"army","军户":"army","軍隊":"army","非人":"","非人類":"",inhuman:""};
    if (Object.hasOwn(aliases, style)) return aliases[style];
    if (/^(law|法戶|法户|執法隊|執法)$/.test(style)) return "law";
    if (/^(army|軍戶|军户|軍隊)$/.test(style)) return "army";
    if (/^(merchant|wealthy|rich|富戶|富人|富户)$/.test(style)) return "merchant";
    if (/^(poor|貧民|贫民)$/.test(style)) return "poor";
    if (/^(incense|香戶|香户)$/.test(style)) return "incense";
    return "";
  }
  function apply() {
    mode = currentMode();
    const own = ownEstate();
    root.dataset.house = own || "";
    root.dataset.estate = mode === "off" || !own ? "plain" : own;
    try {
      const id = new URLSearchParams(location.search).get("id");
      if (id) localStorage.setItem("velenka-estate-" + id, root.dataset.estate);
    } catch {}
  }
  apply();
  document.addEventListener("velenka-profile", apply);
  document.addEventListener("velenka-frame", apply);
  new MutationObserver(apply).observe(root,{attributes:true,attributeFilter:["data-skin","class"]});
  const title = document.querySelector(".academy-campus #page-title");
  if (!title || !document.querySelector(".academy-overview")) return;
  const picker = document.createElement("select");
  picker.className = "estate-picker";
  picker.setAttribute("aria-label","切換角色畫框");
  function fillPicker() {
    const own = ownEstate();
    const selected = mode === "off" ? "off" : "auto";
    picker.replaceChildren(new Option(choices[own] || "本階層", "auto"), new Option("沒階層", "off"));
    picker.value = selected;
  }
  fillPicker();
  picker.onchange = () => {
    mode = picker.value === "off" ? "off" : "auto";
    try { localStorage.setItem(key, mode); } catch {}
    const own = ownEstate();
    window.velenkaSkinSave?.({ base: mode === "off" ? "original" : (skinBase[own] || "original") });
    apply();
    fillPicker();
  };
  document.addEventListener("velenka-profile", () => { apply(); fillPicker(); });
  document.addEventListener("velenka-frame", () => { apply(); fillPicker(); });
  title.title = "切換角色畫框";
  title.append(picker);
})();

// Extend the existing background dialog. Each selection still uses the site's
// own scene handlers so zoom, positioning, rain and saving remain independent.
document.addEventListener("DOMContentLoaded", () => {
  const dialog = document.querySelector("#preview-dialog");
  if (!dialog) return;
  if (typeof sceneGroups !== "undefined" && Array.isArray(sceneGroups)) {
    const stills = sceneGroups.find(([,items]) => items.some(([,src]) => src === "gray"));
    if (stills && !sceneGroups.some(([,items]) => items.some(([,src]) => src === ""))) {
      stills[1].unshift(["畫框原景",""]);
    }
  }
  let linked = false;
  const prepare = () => {
    if (!dialog.open || dialog.querySelector(".estate-link")) return;
    const section = dialog.querySelector(".scene-fold")?.parentElement;
    if (!section) return;
    const groups = [];
    for (const el of section.children) {
      if (el.matches("h3")) groups.push([]);
      else if (el.matches(".scene-fold") && groups.length)
        groups.at(-1).push(...el.querySelectorAll("button.look-choice"));
    }
    if (!groups[0]?.length || !groups[1]?.length) return;
    const label = document.createElement("label");
    label.className = "estate-link";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = linked;
    input.onchange = () => { linked = input.checked; };
    label.append(input,"特寫與全身同步換景");
    section.prepend(label);
    const paint=document.querySelector(".estate-picker");
    if(paint && !location.search.includes("embed=1")){
      const row=document.createElement("label");row.className="estate-link";
      const choice=paint.cloneNode(true);choice.className="";choice.value=paint.value;
      choice.onchange=()=>{paint.value=choice.value;paint.dispatchEvent(new Event("change"))};
      row.append("畫框（即時切換）",choice);section.prepend(row);
    }
    let updating = false;
    section.addEventListener("click", event => {
      const choice = event.target.closest(".scene-fold button.look-choice");
      if (!choice || updating) return;
      const index = groups.findIndex(group => group.includes(choice));
      if (index < 0 || index > 1) return;
      for (const other of groups[index]) if (other !== choice) other.removeAttribute("aria-pressed");
      if (!linked) return;
      const match = groups[1-index].find(item => item.textContent === choice.textContent);
      if (!match) return;
      updating = true;
      try { match.click(); } finally { updating = false; }
    });
  };
  new MutationObserver(prepare).observe(dialog,{attributes:true,attributeFilter:["open"],childList:true});
});

// Independent transparent trim, outside the layers repainted by the scene picker.
for (const parent of document.querySelectorAll("#char-portrait, .academy-body-grid")) {
  const trim = document.createElement("span");
  trim.className = "estate-trim";
  trim.setAttribute("aria-hidden", "true");
  if(parent.matches(".academy-body-grid")) trim.append(document.createElement("i"));
  parent.append(trim);
}

// Keep the name inside the dark face of the plaque when a profile loads.
document.addEventListener("DOMContentLoaded", () => {
  const name = document.querySelector("#char-portrait .portrait-name");
  if (!name) return;
  const fitName = () => {
    const units = Array.from(name.textContent.trim()).reduce((sum, ch) =>
      sum + (/^[\x00-\x7F]$/.test(ch) ? .65 : 1), 0);
    name.style.setProperty("--estate-name-size", Math.max(2.85,Math.min(4.65,21/Math.max(1,units)))+"cqw");
    name.title = name.textContent.trim();
  };
  fitName();
  new MutationObserver(fitName).observe(name, {characterData:true,childList:true,subtree:true});
});

// Read the existing faction separately from the estate skin.
(() => {
  const root = document.documentElement;
  const label = document.querySelector('.academy-campus-brand small');
  if (!label || !document.querySelector('.academy-overview')) return;
  const original = label.textContent;
  const series = {academy:'術士學院',seer:'靈探',law:'執法隊',border:'邊防軍'};
  const initialSeries = new URLSearchParams(location.search).get('startSeries');
  if(Object.hasOwn(series,initialSeries)) root.dataset.faction=initialSeries;
  const override = new URLSearchParams(location.search).get('series');
  function renderSeries(){
    const id = [override,root.dataset.faction].find(v=>Object.hasOwn(series,v)) || 'academy';
    root.dataset.series = id;
    label.textContent = root.dataset.estate==='plain' || root.dataset.estate==='off' ? original : series[id];
  }
  new MutationObserver(renderSeries).observe(root,{attributes:true,attributeFilter:['data-faction','data-estate']});
  renderSeries();
})();

const regaliaHost=document.querySelector('.academy-campus');
if(regaliaHost){const badge=document.createElement('span');badge.className='series-regalia';badge.setAttribute('aria-hidden','true');regaliaHost.append(badge);}

// Decorative enamel pins follow the actual labels, including profile refreshes.
document.addEventListener("DOMContentLoaded",()=>{
 const tags=document.querySelector('.name-tags');
 if(!tags)return;
 const pins=new Map([['學生','student'],['貧民','cap'],['術士','wizard'],['貴族','crown'],['富戶','merchant'],['法戶','judge'],['官戶','minister'],['靈探','seer'],['軍戶','officer'],['邊防軍','guard'],['香戶','incense'],['藝戶','artist'],['平民','town'],['山民','hill'],['精英','elite'],['菁英','elite'],['富人','merchant']]);
 function refresh(){
   for(const tag of tags.querySelectorAll('span'))tag.dataset.pin=pins.get(tag.textContent.trim())||'';
 }
 refresh();
 new MutationObserver(refresh).observe(tags,{childList:true,subtree:true,characterData:true});
});

// Apply the selected frame to the native sheet pages without touching their data.
(()=>{
 const root=document.documentElement;
 const css=new URL('estate-pages.css?v=56',document.currentScript.src).href;
 function sync(frame){
  const doc=frame.contentDocument;
  if(!doc?.querySelector('.item-dossier'))return;
  if(!doc.querySelector('#estate-pages')){
   const link=doc.createElement('link');link.rel='stylesheet';link.href=css;link.id='estate-pages';doc.head.append(link);
  }
  doc.documentElement.dataset.estate=root.dataset.estate;
  doc.documentElement.dataset.series=root.dataset.series;
  doc.documentElement.dataset.house=root.dataset.house||"";
  const label=doc.querySelector('.academy-campus-brand small');
  if(label)label.textContent=document.querySelector('.academy-campus-brand small')?.textContent||'術士學院';
 }
 document.addEventListener('load',e=>{if(e.target.matches?.('iframe.sheet-frame'))sync(e.target)},true);
 new MutationObserver(()=>document.querySelectorAll('.sheet-frame').forEach(sync)).observe(root,{attributes:true,attributeFilter:['data-estate','data-series','data-house']});
})();

// Preserve the site's original button and click handler.
document.addEventListener('DOMContentLoaded', () => {
 const more = document.querySelector('.academy-summary button.profile-open');
 if (!more) return;
 more.setAttribute('aria-label','更多資料');
 more.replaceChildren('更多',document.createElement('br'),'資料');
});

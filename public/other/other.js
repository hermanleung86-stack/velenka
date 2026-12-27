const skinPanel = document.createElement("section");
skinPanel.id = "other-skin";
skinPanel.hidden = true;
skinPanel.setAttribute("aria-label", "卡面風格");
const skinNote = document.createElement("p");
skinNote.className = "skin-note";
skinNote.textContent = "底層只能選自己的階層，或沒階層。沒階層沒有階層背景，全部角色都能用。表層是標記，可疊在上面。";
const bases = [["original", "沒階層", "#1a1c24"], ["noble", "貴族", "#26365a"], ["elite", "菁英", "#155085"], ["official", "官戶", "#7a2428"], ["incense", "香戶", "#6b2d96"], ["army", "軍戶", "#802223"], ["enforcer", "執法隊", "#552969"], ["hill", "山民", "#743025"], ["poor", "貧民", "#563333"], ["inhuman", "非人", "#2c2044"], ["common", "平民", "#176166"], ["merchant", "富戶", "#794710"], ["artist", "藝戶", "#863a57"]];
const baseByOrigin = { 貴族:"noble", 菁英:"elite", 精英:"elite", 官戶:"official", 官員:"official", 香戶:"incense", 法戶:"enforcer", 執法隊:"enforcer", 執法:"enforcer", 軍戶:"army", 軍隊:"army", 山民:"hill", 貧民:"poor", 非人:"inhuman", 非人類:"inhuman", 平民:"common", 富戶:"merchant", 富人:"merchant", 藝戶:"artist" };
function ownBaseId() {
  const raw = (window.velenkaProfile?.origin || document.querySelector(".academy-origin")?.textContent || "").replace(/\s/g, "");
  if (baseByOrigin[raw]) return baseByOrigin[raw];
  const hit = Object.keys(baseByOrigin).sort((a, b) => b.length - a.length).find((key) => raw.includes(key));
  return hit ? baseByOrigin[hit] : "";
}
function frameOff() {
  try { return localStorage.getItem("velenka-frame-v2") === "off"; } catch { return false; }
}
function allowedBases() {
  const own = bases.find((row) => row[0] === ownBaseId());
  return own ? [bases[0], own] : [bases[0]];
}
const factions = [["", "無標記"], ["academy", "術士學院"], ["border", "邊防軍"], ["law", "執法隊"], ["seer", "靈探"]];
function skinGroup(title, rows, field) {
  const block = document.createElement("div");
  block.className = "skin-group";
  const heading = document.createElement("h2");
  heading.textContent = title;
  const grid = document.createElement("div");
  grid.className = "skin-grid";
  const saved = (() => { try { return JSON.parse(localStorage.getItem("velenka-card-skin")) || {}; } catch { return {}; } })();
  for (const [id, label, color] of rows) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    if (color) button.style.setProperty("--chip", color);
    const current = field === "base" ? (frameOff() ? "original" : (ownBaseId() || "original")) : (saved.faction || "");
    button.setAttribute("aria-pressed", String(current === id));
    button.onclick = () => {
      window.velenkaSkinSave?.({ [field]: id });
      for (const node of grid.querySelectorAll("button")) node.setAttribute("aria-pressed", String(node === button));
    };
    grid.append(button);
  }
  block.append(heading, grid);
  return block;
}
skinPanel.append(skinNote, skinGroup("表層・標記", factions, "faction"));
let baseBlock = null;
function mountBases() {
  const known = Boolean((window.velenkaProfile?.origin || document.querySelector(".academy-origin")?.textContent || "").replace(/\s/g, ""));
  const rows = allowedBases();
  const allowed = new Set(rows.map((row) => row[0]));
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("velenka-card-skin")) || {}; } catch { saved = {}; }
  if (known && saved.base && !allowed.has(saved.base)) window.velenkaSkinSave?.({ base: "original" });
  const next = skinGroup("底層・階層", rows, "base");
  if (baseBlock) baseBlock.replaceWith(next);
  else skinPanel.insertBefore(next, skinPanel.lastElementChild);
  baseBlock = next;
}
mountBases();
document.addEventListener("velenka-profile", mountBases);
document.querySelector(".other-content").append(skinPanel);
const skinTab = document.createElement("button");
skinTab.type = "button";
skinTab.textContent = "卡面";
skinTab.setAttribute("aria-controls", "other-skin");
skinTab.setAttribute("aria-pressed", "false");
document.querySelector(".other-switch").append(skinTab);

const tabs = [...document.querySelectorAll('.other-switch button')];

function selectTab(active) {
  for (const tab of tabs) {
    tab.setAttribute('aria-pressed', String(tab === active));
    document.getElementById(tab.getAttribute('aria-controls')).hidden = tab !== active;
  }
}
for (const tab of tabs) tab.addEventListener('click', () => selectTab(tab));
if (location.hash === '#legends') selectTab(tabs[1]);

const lens = document.createElement('div');
lens.className = 'map-lens';
lens.hidden = true;
document.body.append(lens);
for (const art of document.querySelectorAll('.other-map-art')) {
  const summary = art.closest('.other-map')?.querySelector('summary');
  if (summary && !summary.querySelector('.map-zoom-mark')) {
    const mark = document.createElement('span');
    mark.className = 'map-zoom-mark';
    mark.textContent = '🔎';
    summary.append(mark);
  }
  const place = (event) => {
    const rect = art.getBoundingClientRect();
    const naturalW = art.naturalWidth || rect.width;
    const naturalH = art.naturalHeight || rect.height;
    const ratio = naturalW / naturalH;
    const boxRatio = rect.width / rect.height;
    const content = ratio > boxRatio
      ? { width: rect.width, height: rect.width / ratio, x: 0, y: (rect.height - rect.width / ratio) / 2 }
      : { height: rect.height, width: rect.height * ratio, y: 0, x: (rect.width - rect.height * ratio) / 2 };
    const localX = Math.min(content.width, Math.max(0, event.clientX - rect.left - content.x));
    const localY = Math.min(content.height, Math.max(0, event.clientY - rect.top - content.y));
    const size = 220;
    const zoom = 2.2;
    lens.hidden = false;
    lens.style.left = (event.clientX - size / 2) + 'px';
    lens.style.top = (event.clientY - size / 2) + 'px';
    if (!lens.style.backgroundImage) lens.style.backgroundImage = `url("${art.currentSrc || art.src}")`;
    lens.style.backgroundSize = `${content.width * zoom}px ${content.height * zoom}px`;
    lens.style.backgroundPosition = `${size / 2 - localX * zoom}px ${size / 2 - localY * zoom}px`;
  };
  art.addEventListener('pointerenter', () => {
    lens.style.backgroundImage = `url("${art.currentSrc || art.src}")`;
  });
  art.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    art.setPointerCapture?.(event.pointerId);
    place(event);
  });
  art.addEventListener('pointermove', place);
  art.addEventListener('pointerleave', () => { lens.hidden = true; });
}

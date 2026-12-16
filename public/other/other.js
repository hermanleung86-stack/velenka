const skinPanel = document.createElement("section");
skinPanel.id = "other-skin";
skinPanel.hidden = true;
skinPanel.setAttribute("aria-label", "卡面風格");
const skinNote = document.createElement("p");
skinNote.className = "skin-note";
skinNote.textContent = "底層只換顏色，擺位不變。表層是標記，可疊在任一階層上。原版會回到現在這套。";
const bases = [["original", "原版", "#0b141e"], ["noble", "貴族", "#4a3518"], ["elite", "菁英", "#24324e"], ["official", "官戶", "#5a2420"], ["incense", "香戶", "#3d2848"], ["army", "軍戶", "#3a3a22"], ["enforcer", "執法隊", "#1d3348"], ["hill", "山民", "#2a3a24"], ["poor", "貧民", "#3a2a24"], ["inhuman", "非人", "#2c2044"], ["common", "平民", "#4a3018"]];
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
    const current = field === "base" ? (saved.base || "original") : (saved.faction || "");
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
skinPanel.append(skinNote, skinGroup("底層・階層", bases, "base"), skinGroup("表層・標記", factions, "faction"));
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

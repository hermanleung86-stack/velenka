(() => {
const boundId = new URLSearchParams(location.search).get("id");

function withId(href) {
  if (!boundId || !href || !href.startsWith("/")) return href;
  const url = new URL(href, location.origin);
  if (!url.searchParams.has("id")) url.searchParams.set("id", boundId);
  return url.pathname + url.search + url.hash;
}

function rewriteLinks() {
  if (!boundId) return;
  document.querySelectorAll("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href");
    if (!href || !href.startsWith("/")) return;
    anchor.setAttribute("href", withId(href === "/" ? "/card.html" : href));
  });
  document.querySelectorAll("[onclick]").forEach((node) => {
    const code = node.getAttribute("onclick") || "";
    const match = code.match(/location\.href='([^']+)'/);
    if (!match) return;
    const next = match[1] === "/" ? "/card.html" : match[1];
    node.setAttribute("onclick", "location.href='" + withId(next) + "'");
  });
}

function replaceText(root, from, to) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    if (node.textContent.includes(from)) node.textContent = node.textContent.replaceAll(from, to);
  }
}

function setTail(node, value) {
  if (!node || !value) return;
  const text = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  if (text) text.textContent = value;
  else node.append(value);
}

function paintAbilities(card) {
  const rows = new Map((card.attributes ?? []).map((row) => [row.skillName || row.name, Number(row.skillValue ?? row.value) || 0]));
  document.querySelectorAll(".skill-group h2").forEach((heading) => {
    const name = heading.querySelector("span")?.textContent?.trim();
    if (!rows.has(name)) return;
    const strong = heading.querySelector("strong");
    if (strong) strong.textContent = String(rows.get(name));
  });
  document.dispatchEvent(new CustomEvent("velenka-skills"));
}

if (new URLSearchParams(location.search).has("embed")) document.body.classList.add("embed");
if (new URLSearchParams(location.search).get("pane") === "ipad") document.body.classList.add("pane-ipad");

function paint(card) {
  const name = card.name || boundId;
  document.title = name + " · VELENKA";
  replaceText(document.body, "亞歷斯", name);
  document.querySelectorAll("img").forEach((img) => {
    if (img.getAttribute("alt") === "亞歷斯") img.alt = name;
  });
  const saved = (part) => {
    try {
      const outfit = JSON.parse(localStorage.getItem(cardStore("outfit"))) || {};
      return outfit[part] && outfit[part] !== "base" ? outfit[part] : "";
    } catch {
      return "";
    }
  };
  const lookUrl = (id) => "/api/character-look/" + encodeURIComponent(boundId) + "?look=" + encodeURIComponent(id);
  const face = document.querySelector("[data-role=face]") || document.querySelector('img[src*="alex-close"]');
  const faceLook = saved("face");
  const zoom = faceLook ? lookUrl(faceLook) : (card.zoomCutout || card.portrait);
  if (face && zoom) {
    face.src = zoom;
    if (card.zoomCutout && !faceLook) face.classList.add("is-cutout");
  }
  const body = document.querySelector("[data-role=body]") || document.querySelector('img[src*="alex-body"]');
  const bodyLook = saved("body");
  const figure = bodyLook ? lookUrl(bodyLook) : (card.bodyCutout || card.bodyPortrait);
  if (body && figure) {
    body.src = figure;
    if (card.bodyCutout && !bodyLook) body.classList.add("is-cutout");
  }
  window.velenkaProfile = card;
  document.dispatchEvent(new CustomEvent("velenka-profile", { detail: card }));
  const meta = document.querySelectorAll(".academy-identity-meta > span");
  setTail(meta[0], card.occupation);
  setTail(meta[1], card.origin);
  if (window.velenkaUseCard) window.velenkaUseCard(card);
  paintAbilities(card);
}

rewriteLinks();
const pending = window.__velenkaCard || (boundId
  ? fetch("/api/card/" + encodeURIComponent(boundId)).then((response) => (response.ok ? response.json() : null)).catch(() => null)
  : Promise.resolve(null));
const reveal = () => {
  requestAnimationFrame(() => {
    document.documentElement.classList.remove("card-wait");
    document.documentElement.classList.add("name-in");
  });
};
let shown = false;
if (window.__velenkaCardCache) {
  paint(window.__velenkaCardCache);
  shown = true;
  reveal();
}
pending.then((card) => {
  if (card) paint(card);
  if (!shown) reveal();
}).catch(() => { if (!shown) reveal(); });
})();


export function textKey(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `t${(hash >>> 0).toString(36)}`;
}

export function copyKey(host: HTMLElement, origin: string) {
  return host.dataset.gmId || textKey(origin);
}

const SIZE: Record<string, string> = {
  sm: "0.75rem",
  md: "1rem",
  lg: "1.25rem",
  xl: "1.6rem",
};

function ownText(el: HTMLElement) {
  let text = "";
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) text += node.textContent || "";
  }
  return text.replace(/\s+/g, " ").trim();
}

export function paintSurface(root: ParentNode, surface: Record<string, string>) {
  const nodes = root.querySelectorAll<HTMLElement>("p, span, h1, h2, h3, h4, button, a, label, li");
  nodes.forEach((el) => {
    if (el.closest("[data-gm-ui], input, textarea, select, svg")) return;
    const live = ownText(el);
    if (!live || live.length > 160) return;
    if (/^[\d./+\-−]+$/.test(live)) return;
    if (!el.dataset.gmOrigin) el.dataset.gmOrigin = live;
    const origin = el.dataset.gmOrigin;
    const key = copyKey(el, origin);
    const next = surface[key];
    const size = surface[`${key}@s`] || "";
    if (size && SIZE[size]) el.style.fontSize = SIZE[size];
    else if (el.dataset.gmSized) el.style.fontSize = "";
    if (size) el.dataset.gmSized = "1";
    if (!next || next === live) return;
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const raw = node.textContent || "";
      if (!raw.includes(live) && !raw.includes(origin)) continue;
      node.textContent = raw.replace(live, next).replace(origin, next);
      break;
    }
  });
}

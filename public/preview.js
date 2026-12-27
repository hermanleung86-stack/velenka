const find = (selector, root = document) => root.querySelector(selector);
const cardId = new URLSearchParams(location.search).get("id") || "sample";
const cardStore = (name) => "velenka-card-" + cardId + "-" + name;
const dialog = find('#preview-dialog');
const parts = [
  ['head','頭部',4,4,0], ['torso','軀幹',6,6,2], ['rhand','右臂',3,5,1],
  ['lhand','左臂',5,5,1], ['rfoot','右腿',5,5,0], ['lfoot','左腿',5,5,0]
];
let maxTotal = 30;
let mainHP = parts.reduce((sum, part) => sum + part[2], 0);
const total = () => mainHP;
const changeMainHP = amount => { mainHP = Math.max(0, Math.min(maxTotal, mainHP + amount)); };
const selected = parts[2];
const body = find('.academy-body');
const close = () => dialog.close();
function show(title, setup) {
  dialog.replaceChildren();
  const heading = document.createElement('h2');
  heading.textContent = title;
  dialog.append(heading);
  const section = document.createElement('div');
  dialog.append(section);
  setup(section);
  dialog.showModal();
}
function message(title, copy, onConfirm, confirmLabel = '確認') {
  show(title, section => {
    const p = document.createElement('p');
    p.textContent = copy;
    section.append(p);
    actions(section, onConfirm, confirmLabel);
  });
}
function actions(section, onConfirm, label = '確認') {
  const footer = document.createElement('div');
  footer.className = 'academy-dialog-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = onConfirm ? '取消' : '關閉';
  cancel.onclick = close;
  footer.append(cancel);
  if (onConfirm) {
    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.textContent = label || '確認';
    confirm.onclick = () => { onConfirm(); close(); };
    footer.append(confirm);
  }
  section.append(footer);
}
function refresh() {
  find('#main-hp-controls span').textContent = total() + ' / ' + maxTotal;
  const hpTrack = find('#main-hp-track');
  hpTrack.max = maxTotal;
  hpTrack.value = total();
  if (totalMinus) totalMinus.disabled = total() <= 0;
  if (totalPlus) totalPlus.disabled = total() >= maxTotal;
  for (const [id,,hp,max,armor] of parts) {
    const card = find('.academy-part-' + id);
    find('.academy-part-label > span:last-child',card).lastChild.textContent = ' ' + armor;
    const controls = find('.academy-part-controls',card);
    find('span',controls).textContent = hp + '/' + max;
    controls.children[0].disabled = hp === 0;
    controls.children[2].disabled = hp === max;
  }
}
function damage(part) {
  show(part[1] + '受傷', section => {
    section.innerHTML = '<div class="academy-damage-tabs"><button type="button" aria-pressed="true">普通傷害</button><button type="button" aria-pressed="false">直接傷害</button></div><div class="academy-damage-inputs"><label>傷害<input type="number" min="0" value="1"></label><label>破甲<input type="number" min="0" value="0"></label></div><p class="academy-damage-preview" aria-live="polite"></p>';
    let direct = false;
    const [normal, raw] = section.querySelectorAll('button');
    const [hit, pierce] = section.querySelectorAll('input');
    const effective = () => direct ? 0 : Math.max(0, part[4] - Math.max(0, Number(pierce.value) || 0));
    const actual = () => Math.min(part[2], Math.max(0, Math.trunc(Number(hit.value) || 0) - effective()));
    const repaint = () => {
      pierce.disabled = direct;
      normal.setAttribute('aria-pressed', !direct);
      raw.setAttribute('aria-pressed', direct);
      find('p',section).textContent = '護甲 AP ' + part[4] + ' → 有效 AP ' + effective() + ' ｜ 實扣 ' + actual() + ' ｜ 總 HP ' + total() + ' → ' + Math.max(0, total() - actual());
    };
    normal.onclick = () => { direct = false; repaint(); };
    raw.onclick = () => { direct = true; repaint(); };
    hit.oninput = pierce.oninput = repaint;
    repaint();
    actions(section, () => { const loss = actual(); part[2] -= loss; changeMainHP(-loss); refresh(); }, '確認扣血');
  });
}
for (const part of parts) {
  const card = find('.academy-part-' + part[0]);
  const [minus, plus] = card.querySelectorAll('button');
  minus.onclick = () => damage(part);
  plus.onclick = () => message(part[1] + '回復', part[2] + ' → ' + (part[2]+1), () => { part[2]++; changeMainHP(1); refresh(); });
}
const [totalMinus, totalPlus] = find('#main-hp-controls').querySelectorAll('button');
totalMinus.onclick = () => { if (total() <= 0) return; changeMainHP(-1); refresh(); };
totalPlus.onclick = () => { if (total() >= maxTotal) return; changeMainHP(1); refresh(); };
const cash = find('.academy-cash');
let balance = 350;
try {
  const savedCash = localStorage.getItem(cardStore("cash"));
  if (savedCash !== null && /^\d+$/.test(savedCash)) balance = Number(savedCash);
} catch { /* keep the starting amount */ }
find('strong', cash).textContent = balance;
[...cash.querySelectorAll('button')].forEach((btn, i) => btn.onclick = () => {
  const sign = i ? 1 : -1;
  show(sign > 0 ? '增加現金' : '減少現金', section => {
    const label = document.createElement('label');
    label.textContent = '輸入數字';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.value = '1';
    input.inputMode = 'numeric';
    label.append(input);
    section.append(label);
    actions(section, () => {
      const amount = Math.max(0, Math.trunc(Number(input.value) || 0));
      balance = Math.max(0, balance + sign * amount);
      find('strong', cash).textContent = balance;
      try { localStorage.setItem(cardStore("cash"), String(balance)); } catch { /* session only */ }
    });
  });
});
window.velenkaCash = {
  get: () => balance,
  set(next) {
    balance = Math.max(0, Math.trunc(Number(next) || 0));
    find('strong', cash).textContent = balance;
    try { localStorage.setItem(cardStore("cash"), String(balance)); } catch { /* session only */ }
    this.onChange?.(balance);
  },
};
cash.hidden = true;
const more = find('.academy-identity-heading button');
more.classList.add('profile-open');
more.replaceChildren(document.createTextNode('更多'));
const heading = find('.academy-identity-heading');
const name = find('h2', heading);
name.classList.add('portrait-name');
find('#char-portrait').append(name);
const tags = document.createElement('div');
tags.className = 'name-tags';
heading.insertBefore(tags, more);
const paintNameTags = (occupation = '', origin = '') => {
  const chips = ['學生', origin || '香戶', '術士'];
  tags.replaceChildren(...[...new Set(chips)].map(chip => Object.assign(document.createElement('span'), { textContent: chip })));
};
paintNameTags();
const meters = new Map();
const stressPenalties = ['失血', '虛脫', '武器脫手', '道具掉落', '手抖', '發脾氣', '心緒不靈', '強制逃離'];
const penaltyCopy = {
  失血: '固定 −1 生命。',
  虛脫: '固定 −1 能量。',
  武器脫手: '隨機一把武器掉在地上，需花動作拾取。沒有可掉的武器時改為失血。',
  道具掉落: '隨機一件道具掉落或損壞。沒有可掉的道具時改為虛脫。',
  手抖: '近戰、射擊、制服、擒抱相關檢定 −2，維持到這場結束。',
  發脾氣: '全部隊友進行壓力檢定；失敗者壓力 +1。',
  心緒不靈: '直覺、預感、專注，以及危機感知相關檢定 −2，維持到這場結束。',
  強制逃離: '立刻離開戰鬥。本回合不能再攻擊，必須撤離。',
};
const statusKey = cardStore("statuses");
const stressKey = cardStore("stress");
let statuses = [];
try {
  const saved = JSON.parse(localStorage.getItem(statusKey));
  if (Array.isArray(saved)) statuses = saved.filter((item) => typeof item === "string");
} catch { /* none */ }
const statusBoard = document.createElement("section");
statusBoard.id = "doll-status";
statusBoard.innerHTML = "<h3>狀態</h3><p class='status-empty'>沒有狀態</p><ul></ul>";
find(".academy-body").after(statusBoard);
function saveStatuses() {
  try { localStorage.setItem(statusKey, JSON.stringify(statuses)); } catch { /* session only */ }
}
function paintStatuses() {
  const list = statusBoard.querySelector("ul");
  const empty = statusBoard.querySelector(".status-empty");
  list.replaceChildren();
  empty.hidden = statuses.length > 0;
  statuses.forEach((name, index) => {
    const row = document.createElement("li");
    const label = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = name;
    const note = document.createElement("small");
    note.textContent = penaltyCopy[name] || "";
    label.append(title, note);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "移除" + name);
    remove.onclick = () => message("移除狀態", "確定移除「" + name + "」？", () => {
      statuses.splice(index, 1);
      saveStatuses();
      paintStatuses();
    });
    row.append(label, remove);
    list.append(row);
  });
}
paintStatuses();
let stressState = null;
let stressFromPlayer = false;
let stressHadSave = false;
for (const node of document.querySelectorAll('[data-gm-id="res.知識點"]')) node.textContent = '策略點';
for (const meter of document.querySelectorAll('.academy-meter')) {
  const display = find('div:first-child > span:last-child', meter);
  const nums = display?.textContent.match(/\d+/g);
  if (!nums || nums.length < 2) continue;
  let [current, limit] = nums.map(Number);
  const key = meter.textContent.match(/能量|壓力|策略點/)?.[0];
  const paintMeter = () => { display.textContent = current + '/' + limit; };
  if (key === '壓力') {
    let baseLimit = limit;
    try {
      const saved = JSON.parse(localStorage.getItem(stressKey));
      if (saved && Number.isFinite(saved.current) && Number.isFinite(saved.limit)) {
        if (Number.isFinite(saved.base)) baseLimit = saved.base;
        current = saved.current;
        limit = saved.limit;
        stressHadSave = true;
      }
    } catch { /* use the sheet */ }
    const persist = () => {
      paintMeter();
      try { localStorage.setItem(stressKey, JSON.stringify({ current, limit, base: baseLimit })); } catch { /* session only */ }
      paintStrain();
    };
    const burst = () => {
      limit = Math.max(0, limit - 1);
      current = 0;
      const pick = stressPenalties[Math.floor(Math.random() * stressPenalties.length)];
      statuses.push(pick);
      saveStatuses();
      paintStatuses();
      persist();
      message('壓力爆發', pick + '。' + penaltyCopy[pick] + ' 壓力上限 −1，目前壓力已清空。');
    };
    meters.set('壓力', (amount) => {
      current = Math.min(limit, Math.max(0, current + amount));
      persist();
    });
    stressState = {
      set(nextCurrent, nextLimit) {
        current = nextCurrent;
        limit = nextLimit;
        persist();
      },
      read: () => ({ current, limit, base: baseLimit }),
      restore() {
        limit = baseLimit;
        current = Math.min(current, limit);
        persist();
      },
    };
    [...meter.querySelectorAll('button')].forEach((btn, i) => btn.onclick = () => {
      stressFromPlayer = true;
      if (i && current + 1 >= limit) burst();
      else {
        current = Math.min(limit, Math.max(0, current + (i ? 1 : -1)));
        persist();
      }
    });
    paintMeter();
    continue;
  }
  const adjust = amount => {
    current = Math.min(limit, Math.max(0, current + amount));
    paintMeter();
  };
  if (key) {
    meters.set(key, adjust);
    meters.set(key + ':fill', () => { current = limit; paintMeter(); });
  }
  [...meter.querySelectorAll('button')].forEach((btn, i) => btn.onclick = () => adjust(i ? 1 : -1));
}
function paintStrain() {
  const page = find('.char-page');
  if (!page || !stressState) return;
  const max = stressState.read().limit;
  const strain = Math.max(0, Math.min(4, 4 - max));
  page.style.setProperty('--strain', String(strain));
  page.style.setProperty('--bleed', String(strain));
  if (strain) page.dataset.strain = String(strain);
  else delete page.dataset.strain;
  if (strain) page.dataset.bleed = String(strain * 2);
  else delete page.dataset.bleed;
  if (strain >= 3) page.dataset.hurt = 'dying';
  else if (strain >= 2) page.dataset.hurt = 'pain';
  else delete page.dataset.hurt;
  const chill = max <= 1 ? '1' : max === 2 ? '2' : max === 3 ? '3' : '';
  if (chill) {
    page.dataset.chill = chill;
    document.documentElement.dataset.chill = chill;
  } else {
    delete page.dataset.chill;
    delete document.documentElement.dataset.chill;
  }
  const read = stressState.read();
  const base = Number.isFinite(read.base) ? read.base : read.limit;
  const lost = Math.max(0, Math.round(base) - Math.round(read.limit));
  const mind = Math.max(0, Math.min(4, 4 - lost));
  page.dataset.mind = String(mind);
  document.documentElement.dataset.mind = String(mind);
  page.style.setProperty('--mind-fade', ['1', '0.7', '0.5', '0.2', '0'][mind] || '0');
  if (paintStrain.mind !== mind) {
    const prev = paintStrain.mind;
    paintStrain.mind = mind;
    mentalSync(prev === undefined ? mind < 4 : mind < prev);
  }
  if (chill !== paintStrain.last) {
    paintStrain.last = chill;
    window.velenkaRefreshSpeech?.();
  }
}
function greatReset() {
  stressState?.restore();
  meters.get('策略點:fill')?.();
  for (const part of parts) part[2] = part[3];
  mainHP = maxTotal;
  statuses = [];
  saveStatuses();
  paintStatuses();
  refresh();
  paintStrain();
}
paintStrain();
const restKey = cardStore("rest");
const restOwner = sessionStorage.getItem('velenka-rest-owner') || crypto.randomUUID();
sessionStorage.setItem('velenka-rest-owner', restOwner);
function restRequest() {
  try {
    return JSON.parse(localStorage.getItem(restKey));
  } catch {
    return null;
  }
}
function restStatus(section, request) {
  section.replaceChildren();
  const status = document.createElement('p');
  status.textContent = (request.amount === 1 ? '小休息' : '大休息') + '・等待 GM 核准';
  status.setAttribute('role','status');
  const gm = document.createElement('a');
  gm.href = '/gm-rest/';
  gm.target = '_blank';
  gm.rel = 'noopener';
  gm.textContent = '開啟 GM 試玩面板';
  section.append(status, gm);
  actions(section);
}

find('.academy-doll-rest').onclick = () => show('休息', section => {
  for (const [label, amount] of [['小休息', 1], ['大休息', 2]]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preview-rest-choice';
    button.textContent = label;
    const desc = document.createElement('small');
    desc.textContent = '能量 +' + amount + ' ｜ 壓力 −' + amount + ' ｜ 總 HP +' + amount;
    button.append(desc);
    button.onclick = () => message('確定休息', '確定現在可以' + label + '？', () => {
      meters.get('能量')?.(amount);
      meters.get('壓力')?.(-amount);
      changeMainHP(amount);
      refresh();
    });
    section.append(button);
  }
  const forbidden = document.createElement('button');
  forbidden.type = 'button';
  forbidden.className = 'preview-rest-choice';
  forbidden.textContent = '大重置術（禁術）';
  const forbiddenNote = document.createElement('small');
  forbiddenNote.textContent = '密碼後復原壓力上限、補滿策略點和全部生命，並清除狀態。';
  forbidden.append(forbiddenNote);
  forbidden.onclick = () => show('大重置術（禁術）', panel => {
    const copy = document.createElement('p');
    copy.textContent = '這是禁術。輸入密碼才會施放。';
    const input = document.createElement('input');
    input.type = 'password';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', '密碼');
    const err = document.createElement('p');
    err.setAttribute('role', 'status');
    const footer = document.createElement('div');
    footer.className = 'academy-dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = '取消';
    cancel.onclick = close;
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = '施放';
    go.onclick = () => {
      if (input.value !== '!!!!') {
        err.textContent = '密碼不對。';
        input.focus();
        return;
      }
      greatReset();
      close();
    };
    footer.append(cancel, go);
    panel.append(copy, input, err, footer);
    input.focus();
  });
  section.append(forbidden);
  actions(section);
});

function applyApprovedRest() {
  const request = restRequest();
  if (request?.owner !== restOwner || !['approved','rejected'].includes(request.state)) return;
  localStorage.removeItem(restKey);
  if (request.state === 'approved' && [1,2].includes(request.amount)) {
    meters.get('能量')?.(request.amount);
    meters.get('壓力')?.(-request.amount);
    changeMainHP(request.amount);
    refresh();
  }
  if (dialog.open && dialog.querySelector('h2')?.textContent === '休息') {
    const overlay = dialog.querySelector('div');
    overlay.replaceChildren();
    const status = document.createElement('p');
    status.setAttribute('role','status');
    status.textContent = request.state === 'approved' ? 'GM 已核准，休息已結算。' : 'GM 未核准，休息已取消。';
    overlay.append(status);
    actions(overlay);
  }
}
window.addEventListener('storage', event => { if (event.key === restKey) applyApprovedRest(); });
applyApprovedRest();
find('.profile-open').onclick = () => show('更多資料', section => {
  const card = window.velenkaProfile || {};
  const fields = document.createElement('div');
  fields.className = 'profile-fields';
  for (const [label, value] of [
    ['性別', card.gender],
    ['年齡', card.age],
    ['身高', card.height],
    ['體重', card.physique],
    ['背景故事', card.bio],
  ]) {
    const block = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = label;
    const copy = document.createElement('p');
    copy.textContent = value || '—';
    block.append(title, copy);
    fields.append(block);
  }
  section.append(fields);
  actions(section);
});
const portrait = find('#char-portrait');
if (portrait && find('.academy-portrait-tool')) portrait.append(find('.academy-portrait-tool'));
find('.academy-portrait-tool').onclick = () => {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) {
    message('衣櫃', '請先從角色列表打開角色，才能進入衣櫃。');
    return;
  }
  location.href = '/look/' + encodeURIComponent(id);
};
const dressJob = new URLSearchParams(location.search).get('dressJob');
if (dressJob) {
  const bar = document.createElement('div');
  bar.setAttribute('role', 'status');
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:80;display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:12px;background:#16130f;color:#f6efe2;box-shadow:0 8px 24px rgba(0,0,0,.28)';
  const track = document.createElement('span');
  track.style.cssText = 'flex:1;height:8px;border-radius:99px;background:#3a3228;overflow:hidden';
  const fill = document.createElement('span');
  fill.style.cssText = 'display:block;height:100%;width:0;background:#e4bd7d';
  track.append(fill);
  const label = document.createElement('b');
  label.style.cssText = 'font:12px/1.3 sans-serif;font-weight:500';
  label.textContent = '生成中';
  bar.append(track, label);
  document.body.append(bar);
  const paint = (job) => {
    fill.style.width = Math.max(0, Math.min(100, Number(job.progress) || 0)) + '%';
    if (job.status === 'done') {
      label.textContent = '已換上';
      const bust = document.querySelector('#char-portrait img');
      const doll = document.querySelector('.academy-doll-art img');
      const stamp = Date.now();
      if (doll && job.fullBodyUrl) doll.src = job.fullBodyUrl + (job.fullBodyUrl.includes('?') ? '&' : '?') + 'v=' + stamp;
      if (bust && job.closeUpUrl) bust.src = job.closeUpUrl + (job.closeUpUrl.includes('?') ? '&' : '?') + 'v=' + stamp;
      return;
    }
    if (job.status === 'failed') {
      label.textContent = job.prototype ? '原型：未接通' : '失敗，可重試';
      if (!bar.querySelector('button')) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = '重試';
        retry.style.cssText = 'height:32px;border:0;border-radius:8px;padding:0 10px;background:#e4bd7d;color:#1c140c';
        retry.onclick = () => {
          label.textContent = '重試中';
          fetch('/api/dressing-room/jobs/' + encodeURIComponent(dressJob), { method: 'POST' })
            .then(() => window.setTimeout(tick, 600))
            .catch(() => { label.textContent = '重試失敗'; });
        };
        bar.append(retry);
      }
      return;
    }
    label.textContent = job.status === 'queued' ? '排隊' : '生成中';
    window.setTimeout(tick, 1500);
  };
  const tick = () => {
    fetch('/api/dressing-room/jobs/' + encodeURIComponent(dressJob))
      .then((res) => res.ok ? res.json() : Promise.reject())
      .then(paint)
      .catch(() => { label.textContent = '讀不到進度'; });
  };
  tick();
}
const faceWrap = portrait?.querySelector('.char-photo-face span');
const faceBg = faceWrap?.querySelector(':scope > img');
const face = faceWrap?.querySelector('span img');
const dollImageEarly = find('.academy-doll-art img');
let faceDefault = face?.src || '';
let bodyDefault = dollImageEarly?.src || '';
const readStore = (key, fallback) => {
  try {
    const saved = JSON.parse(localStorage.getItem(cardStore(key)));
    return saved ?? fallback;
  } catch {
    return fallback;
  }
};
const writeStore = (key, value) => {
  try { localStorage.setItem(cardStore(key), JSON.stringify(value)); } catch { /* session only */ }
};
let frame = { zoom: 1, x: 50, y: 30, ...readStore('frame', {}) };
frame.zoom = Math.min(2.6, Math.max(1, Number(frame.zoom) || 1));
frame.x = Math.min(100, Math.max(0, Number(frame.x) || 50));
frame.y = Math.min(100, Math.max(0, Number(frame.y) || 30));
const paintFrame = () => {
  const photo = portrait?.querySelector('.char-photo-face span span img') || face;
  if (!photo) return;
  const dx = frame.x - 50;
  const dy = frame.y - 30;
  const moved = frame.zoom !== 1 || dx !== 0 || dy !== 0;
  photo.style.setProperty('object-fit', 'contain', 'important');
  if (!moved) {
    photo.style.removeProperty('object-position');
    photo.style.removeProperty('transform');
    return;
  }
  photo.style.setProperty('object-position', frame.x + '% ' + frame.y + '%', 'important');
  photo.style.transformOrigin = frame.x + '% ' + frame.y + '%';
  photo.style.setProperty('transform', 'translate(' + (dx * 0.45) + '%, ' + (dy * 0.45) + '%) scale(' + frame.zoom + ')', 'important');
};
const sideTool = (className, label, svg) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'academy-portrait-tool portrait-side-tool ' + className;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = svg;
  portrait?.append(button);
  return button;
};
const zoomTool = sideTool('portrait-zoom-tool', '調整特寫', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>');
const fontTool = sideTool('portrait-font-tool', '名字樣式', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 19 12 4l7 15M8 13h8"/></svg>');
const lookTool = sideTool('portrait-look-tool', '換造型', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 7a4 4 0 0 1 8 0v2H8zM6 10h12l-1 10H7z"/></svg>');
zoomTool.onclick = () => openRemote();
const nameStyle = { color: '#fff6e4', stroke: '#000000', font: 'serif', ...readStore('name-style', {}) };
const paintNameStyle = () => {
  if (!name) return;
  const edge = nameStyle.stroke;
  name.style.color = nameStyle.color;
  name.style.webkitTextFillColor = nameStyle.color;
  name.style.paintOrder = 'stroke fill';
  name.style.webkitTextStroke = '2px ' + edge;
  name.style.textShadow = ['-1px 0', '1px 0', '0 -1px', '0 1px', '-1px -1px', '1px -1px', '-1px 1px', '1px 1px'].map((offset) => offset + ' 0 ' + edge).join(', ');
  name.style.fontFamily = nameStyle.font;
};
paintNameStyle();
fontTool.onclick = () => show('名字樣式', section => {
  const colors = [['象牙', '#fff6e4'], ['金', '#e8c27a'], ['白', '#ffffff'], ['紅', '#f0b4b4'], ['藍', '#c5dff5'], ['綠', '#cfe8c4'], ['粉', '#f3c1d8'], ['銀', '#d9dde3'], ['橙', '#f0c08a'], ['紫', '#d7c4f0'], ['青', '#b7e4ea'], ['墨', '#24180f']];
  const strokes = [['黑', '#000000'], ['咖啡', '#3a2412'], ['深紅', '#6b1d1d'], ['深藍', '#1d3a6b'], ['白', '#ffffff'], ['金', '#e8c27a'], ['綠', '#2f6b45'], ['紫', '#5a3d78'], ['灰', '#4a5560'], ['棕', '#6a4a32'], ['藏青', '#10243f'], ['無', 'transparent']];
  const fonts = [
    ['宋', 'serif'], ['黑', 'sans-serif'], ['楷', '"Kaiti TC","KaiTi",serif'], ['等寬', 'ui-monospace,monospace'], ['手寫', 'cursive'], ['圓', 'system-ui,sans-serif'],
    ['仿宋', '"FangSong","STFangsong",serif'], ['隸', '"LiSu","STLiti",serif'], ['細黑', '"PingFang TC","Noto Sans TC",sans-serif'], ['標楷', '"BiauKai","Kaiti TC",serif'], ['粗黑', '"Arial Black",sans-serif'], ['斜宋', 'italic serif'],
    ['明朝', '"Noto Serif TC","Songti TC",serif'], ['黑體', '"Noto Sans TC","PingFang TC",sans-serif'], ['哥德', 'Georgia,"Noto Serif TC",serif'], ['古典', 'Palatino,"Palatino Linotype",serif'], ['手稿', '"Segoe Script","Comic Sans MS",cursive'], ['像素', '"Courier New",monospace'],
    ['圓黑', '"Noto Sans TC",system-ui,sans-serif'], ['明體', '"Source Han Serif TC","Noto Serif CJK TC",serif'], ['幼線', '"Segoe UI","Noto Sans TC",sans-serif'], ['招牌', '"Arial Black","Noto Sans TC",sans-serif'], ['筆記', '"Comic Sans MS",cursive'], ['等寬細', '"Roboto Mono","Noto Sans Mono",monospace'],
  ];
  const group = (title, items, key) => {
    const heading = document.createElement('h3');
    heading.textContent = title;
    const row = document.createElement('div');
    row.className = 'style-choices';
    for (const [label, value] of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'preview-rest-choice';
      button.textContent = '';
      const sample = document.createElement('b');
      sample.textContent = key === 'font' ? '永' : '字';
      if (key === 'color') sample.style.color = value;
      if (key === 'stroke') {
        sample.style.color = '#fff6e4';
        sample.style.webkitTextStroke = '2px ' + value;
        sample.style.paintOrder = 'stroke fill';
      }
      if (key === 'font') sample.style.fontFamily = value;
      const caption = document.createElement('small');
      caption.textContent = label;
      button.append(sample, caption);
      if (nameStyle[key] === value) button.classList.add('is-on');
      button.onclick = () => {
        nameStyle[key] = value;
        paintNameStyle();
        row.querySelectorAll('button').forEach((node) => node.classList.remove('is-on'));
        button.classList.add('is-on');
      };
      row.append(button);
    }
    section.append(heading, row);
  };
  group('顏色', colors, 'color');
  group('邊色', strokes, 'stroke');
  group('字形', fonts, 'font');
  actions(section, () => writeStore('name-style', nameStyle), '確定');
});
const sceneGroups = [
  ['動態', [
    ['學院雨夜', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/academy-rain.gif'],
    ['市集', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/anim-market.gif'],
    ['港口', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/anim-harbor.gif'],
    ['廣場', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/anim-plaza.gif'],
    ['露臺', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/anim-balcony.gif'],
  ]],
  ['場景', [
    ['純灰', 'gray'],
    ['貴族宅邸', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/manor-gate.webp'],
    ['政府廣場', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/gov-plaza.webp'],
    ['學院校門', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/academy-gate.webp'],
    ['林蔭大道', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/tree-avenue.webp'],
    ['金融黃昏', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/finance-dusk.webp'],
    ['市集黃昏', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/market-dusk.webp'],
    ['鋼鐵廠', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/steelworks.webp'],
    ['黑松森林', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/pine-forest.webp'],
    ['咖啡館', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/cafe-dusk.webp'],
    ['警報長廊', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/alarm-hall.webp'],
  ]],
];
const scenes = sceneGroups.flatMap((entry) => entry[1]);
const knownScenes = new Set(scenes.map((pair) => pair[1]));
const keepScene = (value) => (value === 'gray' || knownScenes.has(value) ? value : '');
const scene = { portrait: '', doll: '', rain: false, ...readStore('scene', {}) };
scene.portrait = keepScene(scene.portrait);
scene.doll = keepScene(scene.doll);
scene.rain = !!scene.rain;
const dollStageBox = find('.academy-body-stage');
const dollBackdrop = find('.doll-stage');
const blankFrame = () => ({ zoom: 1, x: 50, y: 50 });
const savedFrames = readStore('frames', null);
const frames = {
  face: { zoom: frame.zoom, x: frame.x, y: frame.y, ...(savedFrames?.face || {}) },
  body: { ...blankFrame(), ...(savedFrames?.body || {}) },
  portrait: { ...blankFrame(), ...(savedFrames?.portrait || {}) },
  doll: { ...blankFrame(), ...(savedFrames?.doll || {}) },
};
const paintLayers = () => {
  frame.zoom = frames.face.zoom;
  frame.x = frames.face.x;
  frame.y = frames.face.y;
  const art = find('.academy-doll-art');
  if (art) {
    const body = frames.body;
    const still = body.zoom === 1 && body.x === 50 && body.y === 50;
    art.style.transformOrigin = '50% 60%';
    art.style.transform = still ? '' : 'translate(' + ((body.x - 50) * 0.2) + '%, ' + ((body.y - 50) * 0.45) + '%) scale(' + body.zoom + ')';
  }
  if (faceBg) {
    const bg = frames.portrait;
    const still = bg.zoom === 1 && bg.x === 50 && bg.y === 50;
    if (still) {
      faceBg.style.removeProperty('object-position');
      faceBg.style.removeProperty('transform');
    } else {
      faceBg.style.objectFit = 'cover';
      faceBg.style.objectPosition = bg.x + '% ' + bg.y + '%';
      faceBg.style.transformOrigin = bg.x + '% ' + bg.y + '%';
      faceBg.style.transform = 'scale(' + bg.zoom + ')';
    }
  }
  const box = find('.academy-body-grid') || dollStageBox;
  if (dollStageBox && dollStageBox !== box) dollStageBox.style.backgroundImage = '';
  if (box) {
    const rain = scene.rain ? 'url("https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/rain.gif")' : '';
    let image = '';
    let color = '';
    let size = 'cover';
    let position = 'center';
    let repeat = 'no-repeat';
    if (scene.doll === 'gray') {
      color = '#8a8a8a';
    } else if (scene.doll) {
      const dollBg = frames.doll;
      size = dollBg.zoom === 1 ? 'cover' : Math.round(dollBg.zoom * 140) + '%';
      position = dollBg.x + '% ' + dollBg.y + '%';
      image = 'url("' + scene.doll + '")';
    }
    const layers = [rain, image].filter(Boolean);
    box.style.backgroundColor = color;
    box.style.backgroundImage = layers.join(', ');
    if (rain && image) {
      box.style.backgroundRepeat = 'repeat, ' + repeat;
      box.style.backgroundSize = '220px auto, ' + size;
      box.style.backgroundPosition = 'center, ' + position;
    } else if (rain) {
      box.style.backgroundRepeat = 'repeat';
      box.style.backgroundSize = '220px auto';
      box.style.backgroundPosition = 'center';
    } else {
      box.style.backgroundRepeat = repeat;
      box.style.backgroundSize = size;
      box.style.backgroundPosition = position;
    }
  }
};
const paintScene = () => {
  const root = document.documentElement;
  const pick = (name, value) => {
    if (!value) {
      delete root.dataset[name];
      root.style.removeProperty('--' + name);
      return;
    }
    root.dataset[name] = value === 'gray' ? 'gray' : 'on';
    root.style.setProperty('--' + name, value === 'gray' ? '#8a8a8a' : 'url("' + value + '")');
  };
  pick('pickedPortrait', scene.portrait);
  pick('pickedDoll', scene.doll);
  if (scene.rain) root.dataset.sceneRain = 'on';
  else delete root.dataset.sceneRain;
  const plate = faceBg?.parentElement;
  if (faceBg) {
    if (scene.portrait === 'gray') {
      faceBg.hidden = true;
      if (plate) plate.style.background = '#8a8a8a';
    } else {
      if (plate) plate.style.background = '';
      faceBg.hidden = !scene.portrait;
      if (scene.portrait) faceBg.src = scene.portrait;
    }
  }
  paintLayers();
  const host = faceBg?.parentElement;
  if (host) {
    let layer = host.querySelector(':scope > .rain-fx');
    if (scene.rain) {
      if (!layer) {
        layer = document.createElement('span');
        layer.className = 'rain-fx';
        layer.setAttribute('aria-hidden', 'true');
        host.append(layer);
      }
    } else if (layer) layer.remove();
  }
};
paintScene();
const remote = document.createElement('div');
remote.className = 'remote-pad';
remote.hidden = true;
remote.innerHTML = '<strong></strong><div class="portrait-joystick"><button type="button" data-pan="y" data-step="-8">↑</button><button type="button" data-zoom="0.15">＋</button><button type="button" data-pan="x" data-step="-8">←</button><button type="button" data-ok="1">確定</button><button type="button" data-pan="x" data-step="8">→</button><button type="button" data-pan="y" data-step="8">↓</button><button type="button" data-zoom="-0.15">－</button></div>';
document.body.append(remote);
let remoteTarget = 'face';
function openRemote() {
  show('要調整哪一個？', section => {
    for (const [id, label] of [['face', '角色特寫'], ['body', '角色全身'], ['portrait', '特寫背景'], ['doll', '全身背景']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'preview-rest-choice';
      button.textContent = label;
      button.onclick = () => {
        remoteTarget = id;
        remote.querySelector('strong').textContent = label;
        dialog.close();
        remote.hidden = false;
      };
      section.append(button);
    }
    actions(section);
  });
}
remote.onclick = (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const item = frames[remoteTarget];
  if (button.dataset.ok) {
    writeStore('frames', frames);
    writeStore('frame', frames.face);
    remote.hidden = true;
    return;
  }
  if (button.dataset.zoom) {
    const minZoom = remoteTarget === 'body' ? 0.4 : 1;
    item.zoom = Math.min(2.6, Math.max(minZoom, +(item.zoom + Number(button.dataset.zoom)).toFixed(2)));
  }
  if (button.dataset.pan === 'x') item.x = Math.min(100, Math.max(0, item.x + Number(button.dataset.step)));
  if (button.dataset.pan === 'y') {
    const min = remoteTarget === 'body' ? -100 : 0;
    const max = remoteTarget === 'body' ? 250 : 100;
    item.y = Math.min(max, Math.max(min, item.y + Number(button.dataset.step)));
  }
  paintLayers();
  paintFrame();
};
const lookUrl = (id) => '/api/character-look/' + encodeURIComponent(cardId) + '?look=' + encodeURIComponent(id);
let outfit = { face: 'base', body: 'base', ...readStore('outfit', {}) };
paintFrame();
const applyOutfit = () => {
  const photo = portrait?.querySelector('.char-photo-face span span img') || face;
  if (photo && outfit.face !== 'base') {
    const next = lookUrl(outfit.face);
    if (photo.getAttribute('src') !== next) {
      photo.classList.toggle('is-cutout', false);
      photo.classList.add('is-look');
      photo.removeAttribute('src');
      photo.src = next;
    }
  }
  if (dollImageEarly && outfit.body !== 'base') {
    const figure = lookUrl(outfit.body);
    if (dollImageEarly.getAttribute('src') !== figure) {
      dollImageEarly.classList.remove('is-cutout');
      dollImageEarly.removeAttribute('src');
      dollImageEarly.src = figure;
      dollImageEarly.addEventListener('load', () => requestAnimationFrame(fitDoll), { once: true });
    }
  }
  paintFrame();
};
lookTool.onclick = async () => {
  show('換造型', section => { section.textContent = '讀取造型…'; });
  let looks = [];
  try {
    const response = await fetch('/api/character-look/' + encodeURIComponent(cardId));
    if (response.ok) looks = (await response.json()).looks || [];
  } catch { /* original only */ }
  const section = dialog.querySelector('div');
  section.replaceChildren();
  const generated = looks.filter((item) => item.id !== 'original').map((item, index) => ({ id: item.id, label: '造型 ' + (index + 1) }));
  const choices = [{ id: 'base', label: '原裝' }, ...generated];
  const build = (title, key) => {
    const heading = document.createElement('h3');
    heading.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'look-grid';
    for (const item of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'look-choice';
      if (outfit[key] === item.id) button.setAttribute('aria-pressed', 'true');
      const thumb = document.createElement('img');
      thumb.alt = '';
      thumb.src = item.id === 'base' ? (key === 'face' ? faceDefault : bodyDefault) : lookUrl(item.id);
      if (key === 'face' && item.id === 'base') thumb.classList.add('is-cutout');
      if (key === 'face' && item.id !== 'base') thumb.classList.add('is-close');
      const caption = document.createElement('span');
      caption.textContent = item.label;
      button.append(thumb, caption);
      button.onclick = () => {
        outfit[key] = item.id;
        applyOutfit();
        grid.querySelectorAll('button').forEach((node) => node.removeAttribute('aria-pressed'));
        button.setAttribute('aria-pressed', 'true');
      };
      grid.append(button);
    }
    section.append(heading, grid);
  };
  build('上圖', 'face');
  build('下圖', 'body');
  actions(section, () => writeStore('outfit', outfit), '確定');
};
const dialogueKey = cardStore("dialogue");
const maxDialogueLines = 10;
const speechBubble = find('.academy-doll-bubble');
const dollStage = find('.academy-body-stage');
const dollGrid = find('.academy-body-grid');
dollStage?.prepend(speechBubble);
for (const name of ['.academy-doll-talk', '.academy-doll-rest', '.academy-doll-background', '.academy-doll-dance']) {
  const node = find(name);
  if (node) dollGrid?.append(node);
}
let dialogueLines = [
  { text: '準備出發。', auto: true, gap: 6 },
  { text: '先看看四周。', auto: true, gap: 6 },
  { text: '跟上，我們走。', auto: true, gap: 6 },
];
try {
  const saved = JSON.parse(localStorage.getItem(dialogueKey));
  if (Array.isArray(saved)) {
    dialogueLines = saved.map((item) => (
      typeof item === 'string'
        ? { text: item.slice(0, 10), auto: true, gap: 6 }
        : { text: String(item?.text || '').slice(0, 10), auto: item?.auto !== false, gap: Math.min(60, Math.max(1, Number(item?.gap) || 6)) }
    )).filter((item) => item.text).slice(0, maxDialogueLines);
  }
} catch {
  // Keep the default line if storage is unavailable or invalid.
}
let nextDialogueLine = 0;
let speechTimer;
let speechOn = true;
try {
  const savedSpeech = JSON.parse(localStorage.getItem(cardStore('speech')));
  if (savedSpeech) speechOn = savedSpeech.on !== false;
} catch { /* keep talking */ }
const autoDialogue = () => dialogueLines.filter((item) => item.auto);
const saveSpeech = () => {
  try { localStorage.setItem(cardStore('speech'), JSON.stringify({ on: speechOn })); } catch { /* session only */ }
};

const talkTool = find('.academy-doll-talk');
if (talkTool) talkTool.onclick = () => show('編輯對話', section => {
  const stop = document.createElement('button');
  stop.type = 'button';
  stop.className = 'preview-rest-choice';
  const paintStop = () => { stop.textContent = speechOn ? '停止說話' : '開始說話'; };
  paintStop();
  stop.onclick = () => {
    speechOn = !speechOn;
    paintStop();
    saveSpeech();
    showNextDialogueLine();
  };
  section.append(stop);
  const rows = [];
  for (let index = 0; index < maxDialogueLines; index += 1) {
    const row = document.createElement('label');
    row.className = 'dialogue-line';
    row.textContent = '第 ' + (index + 1) + ' 句';
    const input = document.createElement('input');
    input.maxLength = 10;
    input.value = dialogueLines[index]?.text || '';
    const gap = document.createElement('input');
    gap.type = 'number';
    gap.min = '1';
    gap.max = '60';
    gap.value = String(dialogueLines[index]?.gap || 6);
    gap.setAttribute('aria-label', '這句停留秒數');
    const auto = document.createElement('input');
    auto.type = 'checkbox';
    auto.checked = dialogueLines[index] ? dialogueLines[index].auto : true;
    const mark = document.createElement('span');
    mark.textContent = '說';
    mark.prepend(auto);
    row.append(input, gap, mark);
    rows.push({ input, auto, gap });
    section.append(row);
  }
  actions(section, () => {
    dialogueLines = rows.map(({ input, auto, gap }) => ({
      text: input.value.trim().slice(0, 10),
      auto: auto.checked,
      gap: Math.min(60, Math.max(1, Number(gap.value) || 6)),
    })).filter((item) => item.text);
    nextDialogueLine = 0;
    showNextDialogueLine();
    try { localStorage.setItem(dialogueKey, JSON.stringify(dialogueLines)); } catch { /* session only */ }
  }, '儲存');
});
function showNextDialogueLine(fromTap) {
  clearTimeout(speechTimer);
  if (!speechBubble) return;
  if (!speechOn && !fromTap) {
    speechBubble.hidden = true;
    return;
  }
  const pool = (fromTap ? dialogueLines : autoDialogue()).filter((item) => item.text);
  const lines = pool.length ? pool : dialogueLines.filter((item) => item.text);
  const line = lines[nextDialogueLine] || lines[0] || { text: '……', gap: 6 };
  speechBubble.hidden = false;
  speechBubble.textContent = String(line.text || '').slice(0, 10);
  nextDialogueLine = lines.length > 1 ? (nextDialogueLine + 1) % lines.length : 0;
  if (speechOn && lines.length > 1) speechTimer = setTimeout(() => showNextDialogueLine(false), (Number(line.gap) || 6) * 1000);
}
function originKey() {
  const alias = { 貴族:'貴族', 菁英:'精英', 精英:'精英', 官戶:'官戶', 官員:'官戶', 香戶:'香戶', 富戶:'富戶', 富人:'富戶', 法戶:'法戶', 軍戶:'軍戶', 軍隊:'軍戶', 執法隊:'法戶', 執法:'法戶', 山民:'山民', 貧民:'貧民', 非人類:'平民', 非人:'平民', 平民:'平民' };
  const raw = (window.velenkaProfile?.origin || document.querySelector('.academy-origin')?.textContent || '平民').replace(/\s/g, '');
  if (alias[raw]) return alias[raw];
  const hit = Object.keys(alias).sort((a, b) => b.length - a.length).find((key) => raw.includes(key));
  return hit ? alias[hit] : '平民';
}
function mentalGaps(stage) {
  return { 4: [0, 0, 0, 0], 3: [4000, 8000, 1, 2600], 2: [2000, 4000, 2, 4200], 1: [800, 2000, 4, 3400], 0: [200, 600, 10, 3200] }[stage];
}
function mentalRoot() {
  const stage = Number(document.documentElement.dataset.mind ?? 4);
  const plate = document.querySelector('.char-photo-plate') || document.querySelector('.char-photo');
  if (!plate || stage >= 4) return document.querySelector('.mental-fx');
  let root = document.querySelector('.mental-fx');
  if (root && root.parentElement !== plate) plate.append(root);
  if (!root) {
  root = document.createElement('div');
  root.className = 'mental-fx';
  root.setAttribute('aria-hidden', 'true');
  const add = (className, src) => {
    const img = document.createElement('img');
    img.className = className;
    img.alt = '';
    if (src) img.dataset.src = src;
    root.append(img);
    return img;
  };
  add('mental-ghost');
  add('mental-chroma mental-chroma-r');
  add('mental-chroma mental-chroma-c');
  add('mental-vignette', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/fx/mental/vignette.png');
  add('mental-heartbeat', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/fx/mental/heartbeat.png');
  add('mental-ink', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/fx/mental/ink_edges.png');
  add('mental-grain', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/fx/mental/grain.png');
  add('mental-cracks', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/fx/mental/cracks.png');
  add('mental-eyes', 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/fx/mental/eyes.png');
  const words = document.createElement('div');
  words.className = 'mental-words';
  root.append(words);
  plate.append(root);
  if (!document.getElementById('mind-warp')) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'mental-svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<filter id="mind-warp" x="-15%" y="-15%" width="130%" height="130%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="3" result="noise"><animate attributeName="baseFrequency" dur="9s" values="0.008;0.015;0.008" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter>';
    document.body.append(svg);
  }
  const face = plate.querySelector('.char-photo-face span span img');
  const syncGhost = () => {
    const src = face?.currentSrc || face?.src || '';
    if (!src) return;
    const style = getComputedStyle(face);
    root.querySelectorAll('.mental-ghost, .mental-chroma').forEach((img) => {
      if (img.getAttribute('src') !== src) img.src = src;
      img.style.objectPosition = style.objectPosition;
      img.style.objectFit = style.objectFit || 'cover';
    });
  };
  syncGhost();
  if (face) {
    face.addEventListener('load', syncGhost);
    new MutationObserver(syncGhost).observe(face, { attributes: true, attributeFilter: ['src'] });
  }
  root._syncGhost = syncGhost;
  }
  root.querySelectorAll('img[data-src]').forEach((img) => {
    if (!img.getAttribute('src')) img.src = img.dataset.src;
  });
  root._syncGhost?.();
  return root;
}
function mentalSay(stage, box) {
  const book = window.VELENKA_MENTAL?.[originKey()] || window.VELENKA_MENTAL?.平民;
  const pool = book?.[stage] || [];
  if (!pool.length) return;
  let line = pool[Math.floor(Math.random() * pool.length)];
  let guard = 0;
  while (line === mentalSync.last && pool.length > 1 && guard++ < 8) line = pool[Math.floor(Math.random() * pool.length)];
  mentalSync.last = line;
  const cap = mentalGaps(stage)[2];
  while (box.children.length >= cap) box.firstElementChild.remove();
  const el = document.createElement('i');
  el.className = 'mental-line m' + stage;
  el.textContent = String(line).slice(0, 5);
  if (stage === 3) {
    el.style.left = (24 + Math.random() * 34) + '%';
    el.style.top = (66 + Math.random() * 16) + '%';
  } else if (stage === 0) {
    el.style.left = (Math.random() * 70) + '%';
    el.style.top = (Math.random() * 80) + '%';
    el.style.fontSize = (0.82 + Math.random() * 0.95) + 'rem';
    el.style.transform = 'rotate(' + ((Math.random() * 12) - 6).toFixed(1) + 'deg)';
  } else {
    el.style.left = (4 + Math.random() * 64) + '%';
    el.style.top = (8 + Math.random() * 72) + '%';
  }
  box.append(el);
  const life = mentalGaps(stage)[3];
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 360);
  }, life);
}
function mentalSync(immediate) {
  const stage = Number(document.documentElement.dataset.mind ?? 4);
  const root = mentalRoot();
  if (!root) return;
  root._syncGhost?.();
  clearTimeout(mentalSync.timer);
  const box = root.querySelector('.mental-words');
  const bubble = document.querySelector('.academy-doll-bubble');
  if (stage >= 4) {
    box.replaceChildren();
    mentalSync.last = '';
    return;
  }
  box.replaceChildren();
  mentalSync.last = '';
  const tick = (show) => {
    if (Number(document.documentElement.dataset.mind ?? 4) !== stage) return;
    if (show) mentalSay(stage, box);
    const gap = mentalGaps(stage);
    mentalSync.timer = setTimeout(() => tick(true), gap[0] + Math.random() * (gap[1] - gap[0]));
  };
  tick(Boolean(immediate));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimeout(mentalSync.timer);
    document.querySelector('.mental-words')?.replaceChildren();
    return;
  }
  const stage = Number(document.documentElement.dataset.mind ?? 4);
  if (stage < 4) mentalSync(true);
});
const speakFromFigure = (event) => {
  const control = event.target.closest('button, a, input, select, textarea');
  if (control && !control.classList.contains('academy-doll-art')) return;
  if (control) event.preventDefault();
  showNextDialogueLine(true);
};
if (dollStage) dollStage.addEventListener('click', speakFromFigure);
const faceHit = find('#char-portrait .char-photo') || find('#char-portrait');
if (faceHit) faceHit.addEventListener('click', speakFromFigure);
window.velenkaRefreshSpeech = () => {
  nextDialogueLine = 0;
  showNextDialogueLine();
};
showNextDialogueLine();
function padScale() {
  const dossier = document.querySelector(".academy-dossier");
  const transform = dossier && getComputedStyle(dossier).transform;
  if (!transform || transform === "none") return 1;
  const match = transform.match(/matrix\(([^,]+)/);
  const scale = match ? Number(match[1]) : 1;
  return scale > 0 ? scale : 1;
}
function fitDoll() {
  const img = find('.academy-doll-art img');
  const art = find('.academy-doll-art');
  const foot = find('.academy-part-lfoot');
  if (!img?.naturalWidth || !art || !foot) return;
  const sample = document.createElement('canvas');
  const sampleWidth = 48;
  const sampleHeight = Math.max(1, Math.round(img.naturalHeight * (sampleWidth / img.naturalWidth)));
  sample.width = sampleWidth;
  sample.height = sampleHeight;
  const context = sample.getContext('2d', { willReadFrequently: true });
  let top = 0;
  let bottom = sampleHeight - 1;
  let left = 0;
  let right = sampleWidth - 1;
  try {
    context.drawImage(img, 0, 0, sampleWidth, sampleHeight);
    const pixels = context.getImageData(0, 0, sampleWidth, sampleHeight).data;
    const solidRow = (row) => {
      for (let x = 0; x < sampleWidth; x += 1) if (pixels[(row * sampleWidth + x) * 4 + 3] > 18) return true;
      return false;
    };
    const solidCol = (column) => {
      for (let y = 0; y < sampleHeight; y += 1) if (pixels[(y * sampleWidth + column) * 4 + 3] > 18) return true;
      return false;
    };
    while (top < bottom && !solidRow(top)) top += 1;
    while (bottom > top && !solidRow(bottom)) bottom -= 1;
    while (left < right && !solidCol(left)) left += 1;
    while (right > left && !solidCol(right)) right -= 1;
  } catch {
    top = Math.round(sampleHeight * 0.04);
    left = Math.round(sampleWidth * 0.2);
    right = sampleWidth - left;
  }
  const artRect = art.getBoundingClientRect();
  const bubbleRect = speechBubble.getBoundingClientRect();
  const footRect = foot.getBoundingClientRect();
  const layoutScale = padScale();
  const headPad = document.body.classList.contains("sheet-ipad") ? 2 : 10;
  const head = Math.max(0, ((speechBubble.hidden ? 28 : bubbleRect.bottom + headPad) - artRect.top) / layoutScale);
  const sole = Math.max(head + 120, art.clientHeight - 8);
  const span = sole - head;
  const contentW = Math.max(1, right - left + 1) / sampleWidth * img.naturalWidth;
  const contentH = Math.max(1, bottom - top + 1) / sampleHeight * img.naturalHeight;
  let scale = span / contentH;
  let pinFeet = false;
  if (document.body.classList.contains("sheet-ipad")) {
    const fitW = Math.max(40, art.clientWidth - 6);
    const widthScale = fitW / contentW;
    if (widthScale < scale) {
      scale = widthScale;
      pinFeet = true;
    }
  }
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const contentCenter = drawW * ((left + (right - left + 1) / 2) / sampleWidth);
  img.style.width = drawW + 'px';
  img.style.height = drawH + 'px';
  img.style.top = (pinFeet
    ? sole - drawH * ((bottom + 1) / sampleHeight)
    : head - drawH * (top / sampleHeight)) + 'px';
  img.style.left = (art.clientWidth / 2 - contentCenter) + 'px';
  const overlay = art.querySelector('.doll-chest') || Object.assign(document.createElement('img'), { className: 'doll-chest', alt: '' });
  if (!overlay.parentElement) art.append(overlay);
  overlay.src = img.currentSrc || img.src;
  overlay.style.width = img.style.width;
  overlay.style.height = img.style.height;
  overlay.style.top = img.style.top;
  overlay.style.left = img.style.left;
  const opaqueTop = top / sampleHeight;
  const opaqueSpan = (bottom - top + 1) / sampleHeight;
  const clipTop = (opaqueTop + opaqueSpan * 0.32) * 100;
  const clipBottom = (1 - (opaqueTop + opaqueSpan * 0.44)) * 100;
  overlay.style.clipPath = 'inset(' + clipTop + '% 36% ' + clipBottom + '% 36%)';
  overlay.hidden = img.dataset.motion !== 'breathe';
}
window.velenkaFitDoll = fitDoll;
const dollImage = find('.academy-doll-art img');
const refitDoll = () => requestAnimationFrame(fitDoll);
if (dollImage.complete) refitDoll();
dollImage.addEventListener('load', refitDoll);
window.addEventListener('resize', refitDoll);
const motions = [['idle', '站立'], ['breathe', '呼吸'], ['stretch', '伸展'], ['nod', '點頭'], ['wave', '揮手'], ['look', '左右看'], ['hop', '輕跳']];
const motionKey = cardStore('motions');
let motionPick = ['breathe', 'nod', 'wave'];
let motionAuto = false;
try {
  const saved = JSON.parse(localStorage.getItem(motionKey));
  if (Array.isArray(saved?.ids)) motionPick = saved.ids.filter((id) => motions.some(([key]) => key === id));
  motionAuto = Boolean(saved?.auto);
} catch { /* defaults */ }
let motionTimer = 0;
let motionIndex = 0;
function applyMotion(id) {
  dollImage.dataset.motion = id || 'idle';
  const overlay = find('.doll-chest');
  if (overlay) overlay.hidden = dollImage.dataset.motion !== 'breathe';
}
function playMotions() {
  clearInterval(motionTimer);
  const ids = motionPick.length ? motionPick : ['idle'];
  if (!motionAuto || ids.length < 2) {
    applyMotion(ids[0]);
    return;
  }
  applyMotion(ids[motionIndex % ids.length]);
  motionTimer = setInterval(() => {
    motionIndex = (motionIndex + 1) % ids.length;
    applyMotion(ids[motionIndex]);
  }, 4000);
}
function saveMotions() {
  try { localStorage.setItem(motionKey, JSON.stringify({ ids: motionPick, auto: motionAuto })); } catch { /* session only */ }
  playMotions();
}
find('.academy-doll-dance').onclick = () => show('動作', section => {
  const boxes = [];
  for (const [id, label] of motions) {
    const row = document.createElement('label');
    row.className = 'dialogue-line';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = motionPick.includes(id);
    box.onchange = () => applyMotion(id);
    row.append(box, document.createTextNode(label));
    boxes.push([id, box]);
    section.append(row);
  }
  const auto = document.createElement('button');
  auto.type = 'button';
  auto.className = 'preview-rest-choice';
  const paintAuto = () => { auto.textContent = motionAuto ? '自動輪流：開' : '自動輪流：關'; };
  paintAuto();
  auto.onclick = () => { motionAuto = !motionAuto; paintAuto(); };
  section.append(auto);
  actions(section, () => {
    motionPick = boxes.filter(([, box]) => box.checked).map(([id]) => id);
    motionIndex = 0;
    saveMotions();
  }, '儲存');
});
playMotions();
find('.academy-doll-background').onclick = () => show('背景', section => {
  const build = (title, key) => {
    const heading = document.createElement('h3');
    heading.textContent = title;
    section.append(heading);
    for (const [groupName, items] of sceneGroups) {
      const fold = document.createElement('details');
      fold.className = 'scene-fold';
      fold.open = true;
      const summary = document.createElement('summary');
      summary.textContent = groupName;
      const grid = document.createElement('div');
      grid.className = 'look-grid is-wide';
      for (const [label, src] of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'look-choice';
        if (scene[key] === src) button.setAttribute('aria-pressed', 'true');
        if (src && src !== 'gray') {
          const thumb = document.createElement('img');
          thumb.alt = '';
          thumb.src = src;
          button.append(thumb);
        } else if (src === 'gray') {
          const swatch = document.createElement('span');
          swatch.className = 'scene-gray';
          button.append(swatch);
        }
        const caption = document.createElement('span');
        caption.textContent = label;
        button.append(caption);
        button.onclick = () => {
          scene[key] = src;
          paintScene();
          grid.querySelectorAll('button').forEach((node) => node.removeAttribute('aria-pressed'));
          button.setAttribute('aria-pressed', 'true');
        };
        grid.append(button);
      }
      fold.append(summary, grid);
      section.append(fold);
    }
  };
  build('特寫', 'portrait');
  build('人仔', 'doll');
  const effectHeading = document.createElement('h3');
  effectHeading.textContent = '特效';
  const effect = document.createElement('button');
  effect.type = 'button';
  effect.className = 'look-choice';
  const rainThumb = document.createElement('img');
  rainThumb.alt = '';
  rainThumb.src = 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/backgrounds/rain.gif';
  const rainCaption = document.createElement('span');
  rainCaption.textContent = '雨效';
  effect.append(rainThumb, rainCaption);
  const paintRainButton = () => effect.setAttribute('aria-pressed', scene.rain ? 'true' : 'false');
  paintRainButton();
  effect.onclick = () => {
    scene.rain = !scene.rain;
    paintRainButton();
    paintScene();
  };
  const effectGrid = document.createElement('div');
  effectGrid.className = 'look-grid is-wide';
  effectGrid.append(effect);
  section.append(effectHeading, effectGrid);
  actions(section, () => writeStore('scene', scene), '確定');
});
for (const button of document.querySelectorAll('.academy-navigation button')) {
  if (!button.hasAttribute('aria-current')) button.onclick = () => message(button.textContent.trim(),'此暫時試玩集中在角色頁。');
}
refresh();
const gearTab = [...document.querySelectorAll('.academy-navigation button')].find(button => button.textContent.trim() === '裝備');
if (gearTab) gearTab.onclick = () => {
  window.location.href = "/items/" + (cardId === "sample" ? "" : "?id=" + encodeURIComponent(cardId));
};

window.velenkaUseCard = (card) => {
  paintNameTags(card.occupation, card.origin);
  const cutout = card.zoomCutout || card.portrait || '';
  const figure = card.bodyCutout || card.bodyPortrait || '';
  if (cutout && !String(cutout).includes('/city/')) faceDefault = cutout;
  if (figure) bodyDefault = figure;
  if (outfit.face !== 'base' || outfit.body !== 'base') applyOutfit();
  else paintFrame();
  const caps = card.partMax;
  if (caps) {
    for (const part of parts) {
      const max = Number(caps[part[0]]);
      if (!Number.isFinite(max)) continue;
      part[3] = max;
      const now = Number(card.partCurrent?.[part[0]]);
      part[2] = Number.isFinite(now) ? Math.max(0, Math.min(max, Math.round(now))) : max;
      part[4] = Number(card.armor) || 0;
    }
  }
  maxTotal = Number.isFinite(Number(card.totalHp)) ? Number(card.totalHp) : 6 + Number(card.body || 0);
  const fromCard = Number.isFinite(Number(card.hpCurrent)) ? Number(card.hpCurrent) : maxTotal;
  mainHP = Math.max(0, Math.min(maxTotal, fromCard));
  if (stressState && !stressFromPlayer && !stressHadSave) {
    stressState.set(Number(card.stressCurrent) || 0, Number(card.stressMax) || stressState.read().limit);
  }
  refresh();
};

const dollShield = find('#doll-shield-status');
const [shieldMinus, shieldPlus] = dollShield.querySelectorAll('button');

function refreshDollShield() {
  const shield = readPreviewShield();
  const meter = find('#shield-track');
  dollShield.hidden = !shield;
  meter.hidden = !shield;
  if (!shield) return;
  find('.doll-shield-label',dollShield).textContent = '盾耐久';
  find('[role=status]',dollShield).textContent = shield.current+' / '+shield.max;
  meter.max = Math.max(1,shield.max);
  meter.style.flexGrow = Math.max(1,shield.max);
  meter.value = shield.current;
  shieldMinus.disabled = shield.current === 0;
  shieldPlus.disabled = shield.current === shield.max;
}

for (const [button, step] of [[shieldMinus,-1],[shieldPlus,1]]) {
  button.onclick = () => {
    const shield = readPreviewShield();
    if (!shield) return refreshDollShield();
    const current = Math.max(0, Math.min(shield.max,shield.current+step));
    writePreviewShield(shield.level,{current,max:shield.max});
    refreshDollShield();
  };
}
refreshDollShield();
window.addEventListener('pageshow', refreshDollShield);
window.addEventListener('storage', event => { if (!event.key || event.key === previewShieldKey) refreshDollShield(); });

for (const axis of document.querySelectorAll('[data-axis]')) {
  const max = 6;
  const key = cardStore("axis3-" + axis.dataset.axis);
  const legacy = cardStore("axis-" + axis.dataset.axis);
  const left = find('[data-side=left]', axis);
  const right = find('[data-side=right]', axis);
  const [leftPlus, rightPlus] = axis.querySelectorAll('button');
  const circles = [...axis.querySelectorAll('.axis-track i')].slice(0, 7);
  circles.forEach((circle, index) => { if (index >= 7) circle.remove(); });
  while (circles.length > 7) circles.pop()?.remove();
  const track = axis.querySelector('.axis-track');
  while (track && track.children.length > 7) track.lastElementChild.remove();
  const tones = {
    order: { left: ['#cbb892', '#9bb7d4', '#4f86c4', '#1d6ec8'], right: ['#cbb892', '#e2b56a', '#e08a3c', '#d4542a'] },
    ethics: { left: ['#cbb892', '#e6d7a4', '#f2d98a', '#ffe7a8'], right: ['#cbb892', '#d98989', '#c45252', '#a32032'] },
  };
  let position = 3;
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null && /^[0-6]$/.test(saved)) position = Number(saved);
    else {
      const old = localStorage.getItem(legacy);
      if (old !== null && /^\d$/.test(old)) position = 3 - Math.round(Math.min(7, Number(old)) / 7 * 3);
    }
  } catch {
    // Adjustments still work for the current view.
  }

  function paint() {
    const leftScore = position < 3 ? 3 - position : 0;
    const rightScore = position > 3 ? position - 3 : 0;
    const level = Math.abs(position - 3);
    const lean = position < 3 ? 'left' : position > 3 ? 'right' : 'mid';
    const palette = tones[axis.dataset.axis] || tones.order;
    const ink = lean === 'mid' ? '#cbb892' : palette[lean][level];
    find('b', left).textContent = leftScore;
    find('b', right).textContent = rightScore;
    circles.forEach((circle, index) => circle.toggleAttribute('data-current', index === position));
    axis.dataset.level = String(level);
    axis.dataset.lean = lean;
    axis.style.setProperty('--axis-ink', ink);
    find('output', axis).textContent = left.textContent + '，' + right.textContent;
    leftPlus.disabled = position <= 0;
    rightPlus.disabled = position >= max;
  }
  for (const [control, step] of [[leftPlus, -1], [rightPlus, 1]]) {
    control.onclick = () => {
      position = Math.max(0, Math.min(max, position + step));
      try {
        localStorage.setItem(key, String(position));
      } catch {
        // Adjustments still work for the current view.
      }
      paint();
    };
  }
  paint();
}

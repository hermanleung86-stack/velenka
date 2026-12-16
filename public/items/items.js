const pick = (s, root = document) => root.querySelector(s);
const groups = ['消耗品', '工具', '任務物品'];
let items = [];
let nextId = 1;
let cash = 40;
let active;
const capacity = 10;
const load = () => items.reduce((sum, item) => sum + item.quantity * (item.slots ?? 1), 0);
const list = pick('#item-list');
const detail = pick('#item-detail');
const dialog = pick('#item-dialog');
const form = pick('#item-form');
const status = pick('#item-status');
{
  const total = pick('#item-total');
  const cardId = new URLSearchParams(location.search).get('id') || 'sample';
  const cashKey = 'velenka-card-' + cardId + '-cash';
  const api = window.parent?.velenkaCash;
  const readCash = () => api ? api.get() : Number(localStorage.getItem(cashKey) || cash);
  const writeCash = (next) => {
    if (api) api.set(next);
    else {
      cash = Math.max(0, next);
      try { localStorage.setItem(cashKey, String(cash)); } catch { /* session only */ }
    }
  };
  if (total && !pick('.bag-cash')) {
    const box = document.createElement('span');
    box.className = 'bag-cash';
    const minus = document.createElement('button');
    const plus = document.createElement('button');
    const figure = document.createElement('strong');
    minus.type = plus.type = 'button';
    minus.textContent = '−';
    plus.textContent = '+';
    minus.setAttribute('aria-label', '減少現金');
    plus.setAttribute('aria-label', '增加現金');
    const paint = () => { figure.textContent = readCash(); cash = readCash(); };
    paint();
    box.append('現金 ', minus, figure, plus);
    const ask = (sign) => {
      const field = element('label', '輸入數字');
      const input = document.createElement('input');
      input.name = 'amount';
      input.type = 'number';
      input.min = '1';
      input.value = '1';
      input.inputMode = 'numeric';
      field.append(input);
      openDialog(sign > 0 ? '增加現金' : '減少現金', [field], '確認', (data) => {
        const amount = Math.max(0, Math.trunc(Number(data.get('amount')) || 0));
        writeCash(readCash() + sign * amount);
        paint();
      });
    };
    minus.onclick = () => ask(-1);
    plus.onclick = () => ask(1);
    if (api) api.onChange = paint;
    pick('#add-item').before(box);
  }
}

function element(tag, value, cls) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (cls) node.className = cls;
  return node;
}
function button(label, action, attrs = {}) {
  const node = element('button', label);
  node.type = 'button';
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.addEventListener('click', action);
  return node;
}
function itemImage(icon) {
  const image = document.createElement('img');
  image.className = 'inventory-icon';
  image.src = 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/items/icons/' + encodeURIComponent(icon || 'special-item') + '.webp';
  image.alt = '';
  image.width = 44;
  image.height = 44;
  image.onerror = () => {
    image.onerror = null;
    image.src = 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/items/icons/special-item.webp';
  };
  return image;
}
function openDialog(title, fields, label, apply) {
  const heading = element('h2', title);
  heading.id = 'item-dialog-title';
  const close = button('×', () => dialog.close(), { 'aria-label': '取消' });
  close.className = 'dialog-close';
  heading.append(close);
  const actions = element('div', '', 'academy-dialog-actions');
  actions.append(button('取消', () => dialog.close()));
  const submit = element('button', label);
  submit.type = 'submit';
  actions.append(submit);
  form.replaceChildren(heading, ...fields, actions);
  form.onsubmit = event => {
    event.preventDefault();
    if (apply(new FormData(form)) !== false) dialog.close();
  };
  if (!dialog.open) dialog.showModal();
}
function render() {
  const shown = items;
  const selected = shown.find(item => item.id === active) || shown[0];
  active = selected?.id;
  pick('#item-total').textContent = load() + '/' + capacity + ' 格';
  list.replaceChildren(...shown.map(item => {
    const row = element('div', '', 'item-bag-row');
    const name = button(item.name, () => {
      active = item.id;
      render();
      list.querySelector('[aria-current=true]')?.focus();
    }, {'aria-current': String(item.id === active)});
    name.className = 'item-row-name';
    name.prepend(itemImage(window.velenkaIconFor?.(item.name, item.icon) || item.icon));
    const minus = button('−', () => adjustQuantity(item, -1), {'aria-label':'減少'+item.name+'數量'});
    const plus = button('＋', () => adjustQuantity(item, 1), {'aria-label':'增加'+item.name+'數量'});
    plus.disabled = load() + item.slots > capacity;
    row.append(name,minus,element('strong',String(item.quantity)),plus);
    return row;
  }));
  if (!selected) {
    list.append(element('p', '暫無道具'));
    detail.replaceChildren(element('p', '選取物品後，詳情會顯示在這裡。'));
    return;
  }
  const heading = element('h2', selected.name);
  heading.prepend(itemImage(window.velenkaIconFor?.(selected.name, selected.icon) || selected.icon));
  const voice = window.velenkaItemVoice?.(selected.name);
  const nodes = [
    element('p', selected.group, 'item-kind'),
    heading,
    element('p', '物品描述', 'item-voice-label'),
    element('p', voice?.plain || selected.description || '沒有備註。', 'item-description'),
  ];
  if (voice?.line) nodes.push(element('p', voice.line, 'item-voice'));
  detail.replaceChildren(...nodes);
}
function adjustQuantity(item, delta) {
  if (delta > 0 && load() + item.slots > capacity) return;
  item.quantity += delta;
  if (item.quantity === 0) items = items.filter(row => row.id !== item.id);
  if (status) status.textContent = item.name + ' · 數量 ' + item.quantity;
  render();
  const control = [...list.querySelectorAll('button')].find(
    btn => btn.getAttribute('aria-label') === (delta > 0 ? '增加' : '減少') + item.name + '數量'
  );
  if (control && !control.disabled) control.focus();
  else list.querySelector('[aria-current=true]')?.focus();
}
function field(label, input) {
  const wrapper = element('label', label);
  wrapper.append(input);
  return wrapper;
}
window.element = element;
window.button = button;
window.openDialog = openDialog;
window.field = field;
window.itemImage = itemImage;
const itemCatalog = (window.VELENKA_ITEMS || [
  ["火機", 20, "lighter", "日常用品", 1],
  ["香煙", 35, "cigarette", "日常用品", 1],
  ["手帕", 10, "handkerchief", "日常用品", 1],
  ["黑超", 50, "sunglasses", "日常用品", 1],
  ["香水", 80, "perfume", "日常用品", 1],
  ["風扇", 55, "fan", "日常用品", 1],
].map(([name, price, icon, group, slots]) => ({ name, price, icon, group, slots }))).map((row) => ({
  name: row.name,
  price: row.price,
  icon: row.icon || "special-item",
  slots: row.slots ?? 1,
  group: row.group,
}));
const catalogGroups = [...new Set(itemCatalog.map((item) => item.group))];

function addToBag(item, cost) {
  if (load() + item.slots > capacity || cash < cost) return false;
  cash -= cost;
  window.parent?.velenkaCash?.set(cash);
  items.push({ ...item, id: nextId++, quantity: 1 });
  active = items.at(-1).id;
  render();
  if (status) status.textContent = (cost ? '已購買 ' : '已加入 ') + item.name;
  return true;
}
function specialItem() {
  const name = document.createElement('input');
  name.name = 'name'; name.required = true; name.maxLength = 60;
  const effect = document.createElement('input');
  effect.name = 'effect'; effect.required = true; effect.maxLength = 200;
  const slots = document.createElement('input');
  slots.name = 'slots'; slots.type = 'number'; slots.min = '1'; slots.max = '10'; slots.value = '1'; slots.required = true;
  const save = data => {
    const label = data.get('name').trim();
    const description = data.get('effect').trim();
    if (!label || !description) {
      const field = label ? effect : name;
      field.setCustomValidity('請輸入內容'); field.reportValidity(); return false;
    }
    const ok = addToBag({name:label,description,group:'特別道具',slots:Number(data.get('slots')),icon:'special-item'},0);
    if (!ok) { slots.setCustomValidity('背包空間不足'); slots.reportValidity(); }
    return ok;
  };
  openDialog('加入特別道具', [field('名稱',name),field('效果',effect),field('格數',slots)],'加入背包',save);
  for (const input of [name,effect,slots]) input.oninput = () => input.setCustomValidity('');
}
function acquisition(item) {
  const row = element('div','','academy-dialog-actions');
  const free = button('免費取得', () => { if (addToBag(item,0)) dialog.close(); });
  const buy = button('購買 · ' + item.price, () => { if (addToBag(item,item.price)) dialog.close(); });
  free.disabled = load() + item.slots > capacity;
  buy.disabled = free.disabled || cash < item.price;
  row.append(free,buy);
  const voice = window.velenkaItemVoice?.(item.name);
  const picture = itemImage(window.velenkaIconFor?.(item.name, item.icon) || item.icon);
  picture.width = 72;
  picture.height = 72;
  openDialog(item.name, [picture, element('p', '佔 '+item.slots+' 格'),
    ...(voice ? [element('p', '物品描述', 'item-voice-label'), element('p', voice.plain, 'item-description'), element('p', voice.line, 'item-voice')] : []),
    ...(free.disabled ? [element('p','背包空間不足。')] : buy.disabled ? [element('p','現金不足，仍可選擇免費取得。')] : []),row], '關閉', () => {});
  form.querySelector('button[type="submit"]').hidden = true;
}
pick('#add-item').onclick = () => {
  const category = document.createElement('select');
  for (const group of ['所有類別', ...catalogGroups]) category.add(new Option(group,group));
  const query = document.createElement('input');
  query.type = 'search'; query.placeholder = '輸入道具名稱';
  const results = element('div','','gear-choices');
  function draw() {
    results.replaceChildren();
    for (const item of itemCatalog) {
      if ((category.value !== '所有類別' && category.value !== item.group) || !item.name.includes(query.value.trim())) continue;
      const option = button(item.name+'・'+item.slots+' 格・標價 '+item.price,() => acquisition(item));
      option.prepend(itemImage(window.velenkaIconFor?.(item.name, item.icon) || item.icon));
      results.append(option);
    }
    if (!results.children.length) results.append(element('p','此類別目前沒有試玩道具。'));
  }
  query.oninput = category.onchange = draw;
  draw();
  openDialog('加入背包道具',[field('道具類別',category),field('搜尋道具',query),results,button('加入特別道具',specialItem)],'關閉',() => {});
  form.querySelector('button[type="submit"]').hidden = true;
};
render();
window.addEventListener('storage', (event) => {
  if (!event.key || event.key.includes('-axis-')) render();
});
document.addEventListener('velenka-profile', () => render());

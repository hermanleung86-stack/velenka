const key = 'velenka-preview-alex-session-records';
let records = [];
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(saved)) records = saved;
} catch {
  // The list remains usable when browser storage is unavailable.
}
const list = document.querySelector('#record-list');
const dialog = document.querySelector('#record-dialog');
const form = dialog.querySelector('form');
const add = document.querySelector('#record-add');
const fields = ['date','title','story','enemies','loot'];
let editing = null;

function node(tag, value = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = value;
  if (className) el.className = className;
  return el;
}

function render() {
  list.replaceChildren();
  if (!records.length) {
    list.append(node('p', '還沒有場次紀錄。', 'record-empty'));
    return;
  }
  for (const record of [...records].sort((a,b) => b.date.localeCompare(a.date) || b.at - a.at)) {
    const card = node('article', '', 'record-entry');
    const header = node('header');
    const date = node('time', record.date.replaceAll('-', ' / '));
    date.dateTime = record.date;
    const edit = node('button', '編輯');
    edit.type = 'button';
    edit.setAttribute('aria-label', '編輯' + record.title);
    edit.addEventListener('click', () => openEditor(record));
    header.append(date, node('h3', record.title), edit);
    card.append(header);
    const notes = node('dl', '', 'record-notes');
    for (const [field, label] of [['story','事件經過'],['enemies','遭遇敵人'],['loot','戰利品']]) {
      if (!record[field]) continue;
      const line = node('div');
      line.append(node('dt', label), node('dd', record[field]));
      notes.append(line);
    }
    if (notes.children.length) card.append(notes);
    if (record === editing) edit.setAttribute('data-edited', '');
    list.append(card);
  }
}

function openEditor(record = null) {
  editing = record;
  document.querySelector('#record-form-title').textContent = record ? '編輯紀錄' : '新增紀錄';
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  for (const field of fields) form.elements[field].value = record?.[field] ?? (field === 'date' ? date : '');
  dialog.showModal();
  form.elements.title.focus();
}

add.addEventListener('click', () => openEditor());
document.querySelector('#record-cancel').addEventListener('click', () => dialog.close());
form.addEventListener('submit', event => {
  event.preventDefault();
  const values = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key,value.trim()]));
  if (!values.title) {
    form.elements.title.value = '';
    form.elements.title.reportValidity();
    return;
  }
  if (editing) Object.assign(editing, values);
  else records.push({...values, at:Date.now()});
  try {
    localStorage.setItem(key, JSON.stringify(records));
  } catch {
    // The current view retains the changes without storage.
  }
  dialog.close();
  render();
  (list.querySelector('[data-edited]') ?? add).focus();
});
render();

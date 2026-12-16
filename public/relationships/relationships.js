const storageKey = "velenka-card-" + (new URLSearchParams(location.search).get("id") || "sample") + "-relationships";
const initial = {
  organization: [{name:'術士學院',relation:'術士學生',level:'',desc:'',effect:''}],
  person: [],
};
let records = initial;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved?.organization) && Array.isArray(saved?.person)) records = saved;
} catch {
  // The preview remains usable when browser storage is unavailable.
}
let activeType = 'person';
const list = document.querySelector('#relation-list');
const dialog = document.querySelector('#relation-dialog');
const form = dialog.querySelector('form');
const add = document.querySelector('#relation-add');
const worldLink = document.querySelector('.world-link');
const npcNames = new Set([...form.elements.name.options].map(option => option.value).filter(Boolean));
const types = [...document.querySelectorAll('.relation-types button')];
const catalog = new Map([...document.querySelector('#faction-data').content.querySelectorAll('details')].map(entry => [
  entry.querySelector('summary').textContent,
  {
    intro: entry.querySelector('p').textContent,
    rewards: [...entry.querySelector('ul').children].map(item => ({
      name: item.querySelector('strong').textContent,
      cost: item.querySelector('span').textContent,
      info: item.querySelector('p').textContent,
    })),
    penalties: [...entry.querySelectorAll('ul')[1].children].map(item => item.querySelector('p').textContent),
  },
]));
for (const name of ['術士學院', ...catalog.keys()]) {
  if (!records.organization.some(record => record.name === name)) {
    records.organization.push({name, relation:name === '術士學院' ? '術士學生' : ''});
  }
}
function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
  } catch {
    // Changes remain available for the current page view.
  }
}

const factionFields = document.querySelector('#relation-faction-fields');

function element(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

const stepsPerLevel = 5;
const maxRank = 5;
const minRank = -3;
const academyIntro = '瓦倫卡術士學院位於主城北方，是全境唯一的官方術士學院。學制為三年寄宿，約有 510 名學生。術士學生在畢業前可以和外部勢力合理合作，正式加入商業、政治或武裝組織則須等到畢業。';

function organizationProgress(record, rank) {
  const panel = element('div', '', 'relation-progress');
  const current = Number(record.progress) || 0;
  const displayed = rank === maxRank ? stepsPerLevel : current;
  const label = element('span', rank === maxRank ? '已達最高等級' : '升級進度 '+current+' / '+stepsPerLevel);
  label.setAttribute('aria-live', 'polite');
  const meter = element('span', '', 'relation-progress-meter');
  meter.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < stepsPerLevel; i++) {
    meter.append(element('i', '', i < displayed ? 'filled' : ''));
  }
  const controls = element('div', '', 'relation-progress-controls');
  for (const [step, symbol, direction] of [[-1,'−','減少'],[1,'＋','增加']]) {
    const button = element('button', symbol);
    button.type = 'button';
    button.dataset.step = step;
    button.setAttribute('aria-label', direction+record.name+'關係進度');
    button.disabled = step > 0 ? rank >= maxRank : current === 0 && rank <= minRank;
    button.addEventListener('click', () => {
      let next = current + step;
      const levelUp = next === stepsPerLevel;
      if (levelUp) {
        record.rank = rank + 1;
        next = 0;
      } else if (next < 0) {
        record.rank = rank - 1;
        next = stepsPerLevel - 1;
      }
      record.progress = next;
      persist();
      render();
      const card = [...list.querySelectorAll('[data-organization]')].find(item => item.dataset.organization === record.name);
      if (levelUp && catalog.has(record.name)) card.querySelector('[data-panel="benefits"]').open = true;
      const target = card.querySelector('button[data-step="'+step+'"]:enabled') ?? card.querySelector('button:enabled');
      target?.focus({preventScroll:true});
    });
    controls.append(button);
  }
  controls.insertBefore(meter, controls.lastElementChild);
  panel.append(label, controls);
  return panel;
}

const personalThreshold = level => Math.max(2, level * 2);

function adjustPersonal(record, change) {
  let level = Math.max(minRank, Number(record.level) || 0);
  let progress = (Number(record.points) || 0) + change;
  if (progress < 0 && level > minRank) {
    level--;
    progress = personalThreshold(level) - 1;
  }
  while (progress >= personalThreshold(level)) {
    progress -= personalThreshold(level);
    level++;
  }
  record.level = String(level);
  record.points = Math.max(0, progress);
}

function personalProgress(record) {
  const panel = element('div', '', 'relation-progress');
  const level = Number(record.level) || 0;
  const points = Number(record.points) || 0;
  const threshold = personalThreshold(level);
  const label = element('span', '進度 '+points+' / '+threshold);
  label.setAttribute('aria-live', 'polite');
  const meter = element('progress', '', 'relation-person-meter');
  meter.max = threshold;
  meter.value = points;
  meter.setAttribute('aria-label', record.name+'關係進度');
  const controls = element('div', '', 'relation-progress-controls');
  for (const [step, symbol, direction] of [[-1,'−','減少'],[1,'＋','增加']]) {
    const button = element('button', symbol);
    button.type = 'button';
    button.dataset.step = step;
    button.setAttribute('aria-label', direction+record.name+'關係進度');
    button.disabled = step < 0 && level <= minRank && points === 0;
    button.addEventListener('click', () => {
      adjustPersonal(record, step);
      persist();
      render();
      const card = [...list.children].find(item => item.dataset.person === record.name);
      (card.querySelector('button[data-step="'+step+'"]:enabled') ?? card.querySelector('button:enabled'))?.focus({preventScroll:true});
    });
    controls.append(button);
  }
  controls.insertBefore(meter, controls.lastElementChild);
  panel.append(label, controls);
  return panel;
}

const npcProfiles = {
  "艾蕾娜・凡斯": {
    "group": "老師",
    "nameEn": "Elena Vance",
    "occupation": "行政秘書",
    "strengths": "行政權威、微觀幻術、強迫性歸納"
  },
  "朱爾・哈特曼": {
    "group": "老師",
    "nameEn": "Jules Hartmann",
    "occupation": "體育與擒抱術教師",
    "strengths": "爆發力、快速擒抱、火系共振"
  },
  "薇奧莉特・華爾茨": {
    "group": "老師",
    "nameEn": "Violet Waltz",
    "occupation": "校醫兼心理醫生",
    "strengths": "記憶編織、心靈干涉、最高醫療與精神評估權"
  },
  "莉娜・瑞恩": {
    "group": "老師",
    "nameEn": "Lina Wren",
    "occupation": "水系教師",
    "strengths": "水系掌控、超能力知識、耐心教學"
  },
  "湯姆・瑞恩": {
    "group": "老師",
    "nameEn": "Tom Wren",
    "occupation": "射擊、機械與軍事知識教師",
    "strengths": "射擊、槍械保養、機械拆解、軍事、近特種兵戰力、免心控"
  },
  "瑟琳・卡爾德": {
    "group": "老師",
    "nameEn": "Serine Calder",
    "occupation": "交涉與直覺教師",
    "strengths": "交涉、說服、安撫、巧手、迴避、直覺、閱讀氣氛、風系"
  },
  "赫克托・布蘭特": {
    "group": "老師",
    "nameEn": "Hector Brandt",
    "occupation": "體術教師、前軍隊將領",
    "strengths": "體術全線、氣勢、威脅、指揮、陣型、土系防禦與重壓、群體光系治療"
  },
  "薇薇安・諾克斯": {
    "group": "老師",
    "nameEn": "Vivien Nox",
    "occupation": "話術與潛行教師",
    "strengths": "話術、潛行、精神抗性、影縫、資訊隱蔽、暗系"
  },
  "卡蓮": {
    "group": "老師",
    "nameEn": "Karen",
    "occupation": "冰系與精神抗性教師",
    "strengths": "冰系、精神抗性、凍結精神波動與魔力流向"
  },
  "瀨名澄風": {
    "nameEn": "Sena Sumika",
    "occupation": "風系導師",
    "group": "老師",
    "strengths": "風系術式"
  }
};
const factionTitles = ['敵對','抵制','疏遠','中立','相識人士','合作者','可信伙伴','重要伙伴','核心伙伴'];
const relationTitles = {
  朋友:['初識','泛泛之交','熟悉朋友','可信朋友','知己','摯友'],
  愛情:['初識','有好感','互相靠近','彼此信任','親密伴侶','深厚伴侶'],
  新認識:['初次見面','認得彼此','開始熟悉','穩定來往','信任彼此','深厚交情'],
  同學:['初識','認得的同學','常見同學','可靠同窗','親近同窗','深交同窗'],
  師生:['初識','認得的師生','固定交流','教學互信','親近師生','深厚師生情誼'],
  盟友:['初識','初次合作','穩定合作','可靠盟友','重要盟友','長期盟友'],
  家人:['疏遠','保持聯絡','日常來往','彼此支持','親近家人','深厚親情'],
  對手:['初遇','認得的對手','熟悉對手','長期對手','主要對手','關鍵對手'],
  其他:['初識','認得彼此','較為熟悉','穩定來往','熟悉彼此','深厚關係'],
};
const relationNotes = [
  '目前只知道對方的公開身分。',
  '已認得彼此，能進行基本的日常互動。',
  '有過數次接觸，開始了解對方的工作和專長。',
  '已累積較多互動，可以談及彼此的看法和共同經歷。',
  '關係更深，適合在劇情中記下重要承諾或共同事件。',
  '關係已相當深厚，具體影響取決於雙方經歷。',
];
const friendNotes = ['剛認識。','認得彼此，見面會打招呼。','已能自在聊天和相約。'];
const romanceNotes = ['剛認識。','開始留意對方，也願意多相處。','互動漸多，可以探索彼此的心意。'];

const factionEmblems = {
  術士學院:['#e8c482','M3 5q5-2 9 2 4-4 9-2v13q-5-2-9 2-4-4-9-2z M12 7v13'],
  奧米茄財團:['#8ad6e1','M4 19h5v-2a7 7 0 1 1 6 0v2h5'],
  月光財團:['#bab8ef','M19 15A8 8 0 0 1 9 5a8 8 0 1 0 10 10z M17 4v4m-2-2h4'],
  萊克斯財團:['#eaa091','m12 3 6 5-6 10-6-10z M7 21h10'],
  星光財團:['#f5cb70','m12 2 2 7 8 3-8 2-2 8-2-8-8-2 8-3z'],
  鐵拳會:['#d8a386','M5 10V7l3-1 2 1 3-2 3 2 3 1v7l-4 5H8l-3-5z M5 10h10'],
  黑渠商會:['#9ababb','M3 8h18v5H3z M6 13v6h12v-6 M9 8V5h6v3'],
  聖燈教團:['#f1d185','M8 8h8l2 11H6z M9 8V6l3-3 3 3v2 M12 11c-2 3-2 5 0 6 2-1 2-3 0-6z'],
  灰燼:['#df9a7f','M12 3c3 5-2 6 1 9 1-1 2-3 2-4 6 8 3 13-3 13-5 0-8-5-5-10 0 4 2 3 3 2 2-3 0-5 2-10z'],
  探索者工會:['#9be1bd','M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z m4 6-2 6-6 2 2-6z'],
  執法隊:['#9bbff1','M12 3 4 6v6c0 3 3 6 8 9 5-3 8-6 8-9V6z M8 12l3 3 5-6'],
  邊防軍:['#adc4a0','M4 20V7h4V4h3v3h2V4h3v3h4v13z M9 20v-6h6v6'],
};

function factionAvatar(name) {
  const avatar = element('span', name.slice(0,2), 'relation-crest');
  const emblem = factionEmblems[name];
  if (!emblem) return avatar;
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',emblem[1]);
  svg.append(path);
  avatar.style.setProperty('--emblem-ink',emblem[0]);
  avatar.replaceChildren(svg);
  return avatar;
}

function profilePanel(record, stage, expanded) {
  const panel = element('details', '', 'relation-fold');
  panel.dataset.panel = 'profile';
  panel.open = expanded;
  panel.append(element('summary','個人資料'));
  const info = npcProfiles[record.name] ?? {};
  const fields = [['公開身分',info.occupation || info.group]];
  if (stage >= 1) fields.push(['常用英文名',info.nameEn]);
  if (stage >= 2) fields.push(['所屬類別',info.group],['專長',info.strengths]);
  if (stage >= 3) fields.push(['互動階段','已有多次交流，可透過場次劇情補充共同經歷。']);
  if (stage >= 4) fields.push(['互動備註',record.effect || '可在劇情中確認對方願意提供的協助。']);
  if (stage >= 5) fields.push(['關係中的承諾','由雙方在劇情中確認，可透過新增個人關係補記。']);
  const list = element('dl', '', 'npc-profile-fields');
  for (const [label,value] of fields) {
    if (value) list.append(element('dt',label),element('dd',value));
  }
  panel.append(list);
  return panel;
}
const personalAttitudes = ['陌生','不喜','厭惡','憎恨'];
const personalAttitudeNotes = [
  '目前只知道對方的公開身分。',
  '對方傾向保持距離，互動較為冷淡。',
  '對方通常會避開接觸，合作需要明確理由。',
  '對方帶有強烈敵意，互動結果依劇情判定。',
];

function appendPointCounter(panel, record, personal) {
  const key = personal ? 'favor' : 'cp';
  const label = personal ? '人情點' : '貢獻點';
  let value = Number(record[key]) || 0;
  const row = element('div', '', 'relation-point-counter');
  const output = element('output');
  output.setAttribute('aria-live','polite');
  const buttons = [[-1,'−','減少'],[1,'＋','增加']].map(([step, symbol, direction]) => {
    const button = element('button', symbol);
    button.type = 'button';
    button.setAttribute('aria-label', direction+record.name+label);
    button.addEventListener('click', () => {
      value = Math.max(0, value + step);
      record[key] = value;
      update();
      persist();
      if (button.disabled) buttons[1].focus({preventScroll:true});
    });
    return button;
  });
  function update() {
    output.textContent = label+' '+value;
    buttons[0].disabled = value === 0;
  }
  update();
  row.append(buttons[0], output, buttons[1]);
  panel.append(row);
}

const organizationTags = {
  術士學院:['學院','教育','術士'],
  奧米茄財團:['財團','科研','科技'],
  月光財團:['財團','科研','醫學'],
  萊克斯財團:['財團','娛樂','商業'],
  星光財團:['財團','媒體','娛樂'],
  鐵拳會:['黑幫','地盤'],
  黑渠商會:['黑幫','地下交易','商業'],
  聖燈教團:['宗教','救濟','教育'],
  灰燼:['反叛','地下組織','武裝'],
  探索者工會:['工會','探索'],
  執法隊:['政府','執法隊','刑事調查'],
  邊防軍:['軍隊','邊境防衛'],
};

function profileTags(profile) {
  if (!profile) return [];
  const occupation = profile.occupation || '';
  if (occupation === '行政秘書') return ['行政','術士學院'];
  if (occupation.includes('校醫')) return ['醫學','心理','術士學院'];
  const tags = [profile.group,'術士學院'].filter(Boolean);
  if (occupation.includes('前軍隊')) tags.push('前軍隊');
  return tags;
}

function appendTags(target, values) {
  if (!values.length) return;
  const tags = element('div', '', 'relation-category-tags');
  tags.append(...values.map(value => element('span',value,'relation-tag')));
  target.append(tags);
}

function personalPhoto(record) {
  const photo = element('button', '', 'relation-photo');
  photo.type = 'button';
  photo.setAttribute('aria-label', '上載' + record.name + '頭像');
  if (record.avatar) {
    const img = document.createElement('img');
    img.src = record.avatar;
    img.alt = '';
    photo.append(img);
  } else if (record.name === '瀨名澄風') {
    const img = document.createElement('img');
    img.src = 'https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/spells/wind/tutor.webp';
    img.alt = '';
    photo.append(img);
  } else {
    photo.append(element('span', '＋'));
  }
  photo.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = 160 / Math.max(image.width, image.height);
          canvas.width = Math.max(1, Math.round(image.width * Math.min(1, scale)));
          canvas.height = Math.max(1, Math.round(image.height * Math.min(1, scale)));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          record.avatar = canvas.toDataURL('image/jpeg', 0.72);
          persist();
          render();
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
    input.click();
  });
  return photo;
}

function render() {
  const openPanels = new Map([...list.querySelectorAll('[data-organization], [data-person]')].map(card => [
    card.dataset.organization ?? card.dataset.person,
    new Set([...card.querySelectorAll('details[open]')].map(detail => detail.dataset.panel)),
  ]));
  const openOrganizations = new Set([...list.querySelectorAll('.organization-fold[open]')].map(fold => fold.dataset.name));
  const openPersons = new Set([...list.querySelectorAll('.person-fold[open]')].map(fold => fold.dataset.person));
  list.replaceChildren();
  const personal = activeType === 'person';
  add.hidden = !personal;
  worldLink.hidden = personal;
  const visible = personal ? records.person.filter(record => npcNames.has(record.name)) : records.organization;
  if (!visible.length) {
    list.append(element('p', '暫無個人關係', 'relation-empty'));
    return;
  }
  for (const record of visible) {
    const card = element('article', '', 'relation-record');
    const crest = personal ? personalPhoto(record) : factionAvatar(record.name);
    crest.setAttribute('aria-hidden', personal ? 'false' : 'true');
    const text = element('div', '');
    const heading = element('div', '', 'relation-heading');
    heading.append(element('h2', record.name));
    text.className = 'relation-body';
    for (const value of [personal ? (Number(record.level) > 0 ? record.relation : null) : record.name === '術士學院' && record.relation === '術士學生' ? null : record.relation, personal ? null : record.level]) {
      if (value) text.append(element('span', value, 'relation-tag'));
    }
    let progress;
    if (personal) {
      card.dataset.person = record.name;
      const level = Number(record.level) || 0;
      const stage = Math.max(0, Math.min(5, level));
      const names = relationTitles[record.relation] ?? relationTitles.其他;
      const specific = record.relation === '朋友' ? friendNotes : record.relation === '愛情' ? romanceNotes : [];
      heading.append(element('span','Lv.'+level+' · '+(level <= 0 ? personalAttitudes[-level] : names[stage]),'relation-tag'));
      const profile = npcProfiles[record.name];
      appendTags(text, profileTags(profile));
      text.append(element('p', profile?.occupation ? record.name+'是'+profile.occupation+'。' : profile?.group || '暫無公開介紹', 'npc-intro'));
      text.append(element('p', level <= 0 ? personalAttitudeNotes[-level] : specific[stage] ?? relationNotes[stage], 'relation-next'));
      const notes = element('details', '', 'relation-fold');
      notes.dataset.panel = 'notes';
      notes.open = openPanels.get(record.name)?.has('notes') ?? false;
      const noteForm = element('form', '', 'relation-note-editor');
      const field = element('textarea');
      field.setAttribute('aria-label', record.name+'備註');
      field.value = record.desc ?? '';
      field.maxLength = 600;
      field.rows = 3;
      const save = element('button','儲存備註');
      save.type = 'submit';
      const status = element('span','');
      status.setAttribute('role','status');
      const summary = element('summary',record.desc?.trim() ? '備註' : '新增備註');
      noteForm.addEventListener('submit', event => {
        event.preventDefault();
        record.desc = field.value.trim();
        persist();
        summary.textContent = record.desc ? '備註' : '新增備註';
        status.textContent = '已儲存';
      });
      noteForm.append(field, save, status);
      notes.append(summary, noteForm);
      text.append(notes);
      text.append(profilePanel(record, stage, openPanels.get(record.name)?.has('profile') ?? false));
      progress = personalProgress(record);
    } else {
      const rank = Number(record.rank) || 0;
      const identity = element('div', '', 'relation-heading-meta');
      identity.append(element('span', 'Lv.'+rank+' · '+factionTitles[rank+3], 'relation-tag'));
      heading.append(identity);
      card.dataset.organization = record.name;
      progress = organizationProgress(record, rank);
      appendTags(text, organizationTags[record.name] ?? []);
      const faction = catalog.get(record.name);
      const expanded = openPanels.get(record.name);
      const intro = element('details', '', 'relation-fold');
      intro.dataset.panel = 'intro';
      intro.open = expanded?.has('intro') ?? false;
      intro.append(element('summary','簡介'),element('p', record.name === '術士學院' ? academyIntro : faction?.intro || '暫無組織簡介'));
      text.append(intro);
      const benefits = element('details', '', 'relation-fold');
      benefits.dataset.panel = 'benefits';
      benefits.open = expanded?.has('benefits') ?? false;
      benefits.append(element('summary', '已解鎖福利'));
      const unlocked = element('ul', '', 'relation-benefit-list');
      for (const [index, reward] of (faction?.rewards ?? []).entries()) {
        const level = index + 1;
        if (rank < level) continue;
        const line = element('li', '', 'relation-benefit');
        const redeemed = record.redeemed?.includes(level);
        const prerequisite = Array.from({length: index}, (_, i) => i + 1).some(lv => !record.redeemed?.includes(lv));
        const status = redeemed ? '已兌換' : prerequisite ? '需先兌換較低級福利' : '未兌換';
        line.append(element('strong', reward.name), element('span', reward.cost, 'relation-tag'),
          element('span', status, 'relation-tag'), element('p', reward.info));
        unlocked.append(line);
      }
      benefits.append(unlocked.children.length ? unlocked : element('p', faction ? '尚未達到福利所需等級' : '設定集目前沒有列出這個組織的等級福利', 'relation-next'));
      if (rank < 0 && faction?.penalties[-rank-1]) benefits.append(element('p','目前負面效果 · '+faction.penalties[-rank-1]));
      text.append(benefits);
    }
    if (!personal && record.desc) text.append(element('p', record.desc));
    if (!personal && record.effect) text.append(element('p', record.effect, 'relation-effect'));
    if (!personal) card.append(crest);
    card.append(heading, text);
    if (progress) {
      appendPointCounter(progress, record, personal);
      card.append(progress);
    }
    if (personal) {
      const fold = element('details', '', 'person-fold');
      fold.dataset.person = record.name;
      fold.open = openPersons.has(record.name);
      const summary = element('summary', '', 'person-summary');
      const shownLevel = Number(record.level) || 0;
      const shownStage = Math.max(0, Math.min(5, shownLevel));
      const shownNames = relationTitles[record.relation] ?? relationTitles.其他;
      summary.append(
        crest,
        element('span', record.name, 'person-name'),
        element('span', 'Lv.' + shownLevel + ' · ' + (shownLevel <= 0 ? personalAttitudes[-shownLevel] : shownNames[shownStage]), 'relation-tag')
      );
      fold.append(summary, card);
      list.append(fold);
    } else {
      const fold = element('details', '', 'organization-fold');
      fold.dataset.name = record.name;
      fold.open = openOrganizations.has(record.name);
      const summary = element('summary', '', 'organization-summary');
      summary.append(factionAvatar(record.name), element('span', record.name, 'organization-name'), element('span','Lv.'+(Number(record.rank) || 0)+' · '+factionTitles[(Number(record.rank) || 0)+3],'relation-tag'));
      fold.append(summary, card);
      list.append(fold);
    }
  }
}

for (const type of types) {
  type.addEventListener('click', () => {
    activeType = type.dataset.type;
    for (const option of types) option.setAttribute('aria-pressed', String(option === type));
    render();
  });
}

add.addEventListener('click', () => {
  form.reset();
  dialog.showModal();
  form.elements.name.focus();
});
form.elements.name.addEventListener('change', () => {
  const record = records.person.find(person => person.name === form.elements.name.value);
  form.elements.level.value = Number(record?.level) || 0;
  form.elements.relation.value = record?.relation ?? '';
  form.elements.desc.value = record?.desc ?? '';
});
document.querySelector('#relation-cancel').addEventListener('click', () => dialog.close());
form.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const level = Number(data.level);
  if (!npcNames.has(data.name) || !Number.isSafeInteger(level) || level < minRank) return;
  let record = records.person.find(person => person.name === data.name);
  if (!record) {
    record = {name:data.name};
    records.person.push(record);
  }
  record.relation = data.relation;
  if (level !== (Number(record.level) || 0)) record.points = 0;
  record.level = String(level);
  record.desc = data.desc.trim();
  persist();
  dialog.close();
  render();
});
render();

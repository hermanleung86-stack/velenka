const sheet = document.querySelector('.ability-sheet');
const explain = document.querySelector('.skill-explain');
const original = sheet.innerHTML;
const columns = [
  [
    ['戰鬥', 'attack', ['近戰格鬥', '射擊/投擲', '擒抱/控制']],
    ['防禦', 'defense', ['閃避/反應', '耐力/承受', '運動/推拉']],
    ['調查', 'survey', ['搜查/痕跡', '觀察/聆聽', '閱讀氣氛', '直覺/導航']],
    ['隱蔽', 'stealth', ['潛行/躲藏', '巧手/喬裝']],
    ['思維', 'mind', ['分析/道理', '計劃/策略']],
  ],
  [
    ['社交', 'social', ['取悅/信任', '騙術/表演', '引導/交涉', '打動/領導']],
    ['社會知識', 'society', ['法律/商業', '勢力/傳聞', '神秘/另類']],
    ['專業知識', 'craft', ['科技/工程', '醫療/生物', '地理/自然']],
    ['精神', 'spirit', ['專注/回憶', '勇氣/抵抗', '安撫/激勵', '殘酷/脅逼']],
  ],
];
const bar = document.createElement('div');
bar.className = 'ability-sort';
const head = document.createElement("header");
head.className = "ability-head";
head.innerHTML = "<span class=\"ability-role\"></span>";
sheet.before(head);
bar.innerHTML = '<button type="button" data-mode="attr" aria-pressed="false">按屬性</button><button type="button" data-mode="kind" aria-pressed="true">按種類</button>';
sheet.before(bar);
function byKind() {
  const items = [...sheet.querySelectorAll('li')];
  if (!items.length) return;
  sheet.classList.add('is-kind');
  sheet.replaceChildren();
  const wrap = document.createElement('div');
  wrap.className = 'kind-columns';
  for (const column of columns) {
    const col = document.createElement('div');
    col.className = 'kind-column';
    for (const [name, tone, list] of column) {
      const group = document.createElement('section');
      group.className = 'skill-group is-slim tone-' + tone;
      const title = document.createElement('h2');
      title.append(Object.assign(document.createElement('span'), { textContent: name }));
      const ul = document.createElement('ul');
      for (const skill of list) {
        const row = items.find((item) => item.querySelector('.skill-name')?.textContent.trim() === skill);
        if (row) ul.append(row);
      }
      if (!ul.children.length) continue;
      group.append(title, ul);
      col.append(group);
    }
    wrap.append(col);
  }
  sheet.append(wrap);
}
function showExplain(skill) {
  if (!explain) return;
  explain.replaceChildren();
  if (!skill?.classList.contains('is-active')) {
    explain.classList.remove('is-on');
    return;
  }
  explain.classList.add('is-on');
  const title = document.createElement('strong');
  title.textContent = skill.querySelector('.skill-name')?.textContent.trim() || '';
  const body = document.createElement('p');
  body.textContent = skill.dataset.about || '';
  explain.append(title, body);
  if (skill.dataset.note) {
    const note = document.createElement('small');
    note.textContent = skill.dataset.note;
    explain.append(note);
  }
}
bar.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  for (const node of bar.querySelectorAll('button')) node.setAttribute('aria-pressed', String(node === button));
  if (button.dataset.mode === 'attr') {
    sheet.classList.remove('is-kind');
    sheet.innerHTML = original;
  } else byKind();
  applyMods();
  showExplain(null);
});

document.addEventListener('click', event => {
  const skill = event.target.closest('.skill-trigger');
  const current = sheet.querySelector('.is-active');
  current?.classList.remove('is-active');
  if (skill && skill !== current) {
    skill.classList.remove('is-dismissed');
    skill.classList.add('is-active');
  } else if (skill) {
    skill.classList.add('is-dismissed');
  }
  showExplain(skill && skill.classList.contains('is-active') ? skill : null);
});
sheet.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const current = sheet.querySelector('.is-active');
  current?.classList.remove('is-active');
  current?.classList.add('is-dismissed');
  event.target.closest('.skill-trigger')?.classList.add('is-dismissed');
  showExplain(null);
});
sheet.addEventListener('focusin', event => {
  event.target.closest('.skill-trigger')?.classList.remove('is-dismissed');
});
sheet.addEventListener('pointerover', event => {
  const skill = event.target.closest('.skill-trigger');
  if (event.pointerType === 'mouse') skill?.classList.remove('is-dismissed');
});
byKind();

const skillAttr = {
  '近戰格鬥': '體術', '運動/推拉': '體術', '擒抱/控制': '體術', '耐力/承受': '體術',
  '閃避/反應': '靈巧', '潛行/躲藏': '靈巧', '巧手/喬裝': '靈巧', '射擊/投擲': '靈巧',
  '搜查/痕跡': '感知', '觀察/聆聽': '感知', '閱讀氣氛': '感知', '直覺/導航': '感知',
  '取悅/信任': '社交', '騙術/表演': '社交', '引導/交涉': '社交', '打動/領導': '社交',
  '分析/道理': '知識', '法律/商業': '知識', '科技/工程': '知識', '醫療/生物': '知識',
  '地理/自然': '知識', '勢力/傳聞': '知識', '神秘/另類': '知識', '計劃/策略': '知識',
  '勇氣/抵抗': '精神', '殘酷/脅逼': '精神', '專注/回憶': '精神', '安撫/激勵': '精神',
};
const personalityBook = {
  '警覺性高': ['直覺/導航', '專注/回憶'],
  '陰沉': ['搜查/痕跡', '取悅/信任'],
  '陰沉多疑': ['搜查/痕跡', '取悅/信任'],
  '自私': ['引導/交涉', '安撫/激勵'],
  '慷慨': ['取悅/信任', '引導/交涉'],
  '控制慾強': ['打動/領導', '取悅/信任'],
  '隨遇而安': ['安撫/激勵', '計劃/策略'],
  '固執': ['勇氣/抵抗', '引導/交涉'],
  '野心勃勃': ['計劃/策略', '安撫/激勵'],
  '重情重義': ['取悅/信任', '殘酷/脅逼'],
  '沉穩': ['勇氣/抵抗', '閃避/反應'],
  '遲鈍': ['耐力/承受', '閱讀氣氛'],
  '圓滑': ['引導/交涉', '殘酷/脅逼'],
  '優柔寡斷': ['分析/道理', '計劃/策略'],
  '不拘一格': ['直覺/導航', '法律/商業'],
  '極難受控': ['閃避/反應', '專注/回憶'],
  '冷酷': ['殘酷/脅逼', '安撫/激勵'],
  '高執行力': ['計劃/策略', '閱讀氣氛'],
  '急躁': ['運動/推拉', '專注/回憶'],
  '愛護自然': ['地理/自然', '殘酷/脅逼'],
  '討厭浪費': ['計劃/策略', '引導/交涉'],
  '追求效率': ['科技/工程', '安撫/激勵'],
  '大局觀強': ['計劃/策略', '巧手/喬裝'],
  '光明正大': ['取悅/信任', '潛行/躲藏'],
  '公平公正': ['引導/交涉', '騙術/表演'],
  '耐心': ['專注/回憶', '閃避/反應'],
  '迴避問題': ['潛行/躲藏', '引導/交涉'],
  '信念堅定': ['勇氣/抵抗', '引導/交涉'],
  '喪失理性': ['神秘/另類', '分析/道理'],
  '親和力強': ['取悅/信任', '殘酷/脅逼'],
  '表裏不一': ['騙術/表演', '打動/領導'],
  '共鳴': ['閱讀氣氛', '殘酷/脅逼'],
  '適應力強': ['騙術/表演', '專注/回憶'],
  '失去自我': ['巧手/喬裝', '勇氣/抵抗'],
  '感恩': ['安撫/激勵', '殘酷/脅逼'],
  '傷痛停滯': ['專注/回憶', '勇氣/抵抗'],
  '客觀視角': ['分析/道理', '安撫/激勵'],
  '宿命消極': ['直覺/導航', '打動/領導'],
  '沒時間觀念': ['耐力/承受', '計劃/策略'],
};
const stratumBook = {
  '山民': { '運動/推拉': 2, '地理/自然': 2, '直覺/導航': 2, '潛行/躲藏': 1, '射擊/投擲': 1, '法律/商業': -2, '引導/交涉': -2 },
};
function pickedMods() {
  let picks = {};
  try { picks = JSON.parse(localStorage.getItem('velenka-stratum-picks')) || {}; } catch { /* none */ }
  const bonus = { core: 2, minor: 1, weak: -2 };
  const mods = {};
  for (const [slot, skill] of Object.entries(picks)) {
    if (!skill || !bonus[slot]) continue;
    mods[skill] = (mods[skill] || 0) + bonus[slot];
  }
  return mods;
}
function personalityMods() {
  const traits = window.velenkaProfile?.traits;
  const names = Array.isArray(traits) && traits.length ? traits.map(String) : ['警覺性高', '陰沉'];
  const mods = {};
  for (const trait of names) {
    const pair = personalityBook[trait] || personalityBook[trait.replace(/多疑$/, '')];
    if (!pair) continue;
    mods[pair[0]] = (mods[pair[0]] || 0) + 1;
    mods[pair[1]] = (mods[pair[1]] || 0) - 1;
  }
  return mods;
}
function applyMods() {
  const profile = window.velenkaProfile || {};
  const attrs = new Map((profile.attributes ?? []).map((row) => [row.skillName || row.name, Number(row.skillValue ?? row.value) || 0]));
  const origin = profile.origin || '山民';
  const allowed = stratumBook[origin] || {};
  const persona = personalityMods();
  const chosen = pickedMods();
  for (const button of document.querySelectorAll('.skill-trigger')) {
    const name = button.querySelector('.skill-name')?.textContent.trim();
    if (!name) continue;
    if (!button.dataset.base) {
      const first = Number(button.querySelector('.skill-formula')?.textContent.match(/-?\d+/)?.[0]);
      button.dataset.base = String(Number.isFinite(first) ? first : 0);
    }
    const attr = skillAttr[name];
    const base = attrs.has(attr) ? attrs.get(attr) : Number(button.dataset.base);
    let total = base;
    const bits = [];
    const person = persona[name] || 0;
    const fromOrigin = chosen[name] && allowed[name] ? chosen[name] : 0;
    if (person) total += person;
    if (fromOrigin) total += fromOrigin;
    const formula = button.querySelector('.skill-formula');
    const score = button.querySelector('.skill-total');
    if (formula) {
      const extra = [];
      if (person) extra.push((person > 0 ? '+ ' : '− ') + Math.abs(person));
      if (fromOrigin) extra.push((fromOrigin > 0 ? '+ ' : '− ') + Math.abs(fromOrigin));
      formula.textContent = extra.length ? base + ' ' + extra.join(' ') + ' =' : base + ' =';
    }
    if (score) score.textContent = String(total);
    if (person) bits.push('性格 ' + (person > 0 ? '+' : '−') + Math.abs(person));
    if (fromOrigin) bits.push('階層 ' + (fromOrigin > 0 ? '+' : '−') + Math.abs(fromOrigin));
    button.dataset.note = bits.length ? '基礎 ' + (attr || '') + ' ' + base + ' · ' + bits.join(' · ') : '基礎 ' + (attr || '') + ' ' + base;
    const active = button.classList.contains('is-active');
    if (active) showExplain(button);
  }
}
applyMods();
showExplain(null);
document.addEventListener('velenka-skills', applyMods);

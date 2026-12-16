const list = document.querySelector('.folio-list');
const casterPanel = document.querySelector('.folio-caster');
const status = document.querySelector('.folio-status');
const filters = [...document.querySelectorAll('.folio-filters button')];
const schoolButton = document.querySelector('.folio-school');
const filterGroup = document.getElementById(schoolButton.getAttribute('aria-controls'));
const picker = document.querySelector('#folio-school-select');
const preview = document.querySelector('.folio-preview-toggle input:not(#folio-show-guides)');
const showGuides = document.querySelector('#folio-show-guides');

const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = value => String(value).replace(/[&<>"]/g, char => replacements[char]);
const icons = {
  detail: 'M5 5h14m-14 7h14m-14 7h9',
  guide: 'M12 5c-3-2-6-2-10-2v15c4 0 7 0 10 2 3-2 6-2 10-2V3c-4 0-7 0-10 2zm0 0v15',
  quick: 'm13 2-9 12h7l-1 8 10-12h-7z',
  mastery: 'M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10z',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;

let schools;
let windArt;
let filter = null;

function renderSpell(spell, school) {
  const { key, name, level, lesson, page } = spell;
  const art = school.name === '風系' ? windArt.find(item => item.name === name) : undefined;
  const rank = spell.rules.filter(part => /快速|精通/.test(part.title));
  const options = level ? [['quick', '快速'], ['mastery', '精通']].map(([type, label]) => {
    const unavailable = rank.some(part =>
      (part.title === label && part.text.startsWith('不適用')) ||
      new RegExp(label + '[:：]\\s*不適用').test(part.text));
    const state = label + (unavailable ? '不適用' : '未習得');
    return `<span tabindex="0" aria-label="${state}" title="${state}">${icon(type)}<b class="mastery-cross" aria-hidden="true">×</b></span>`;
  }).join('') : '';
  const storyboard = number => {
    const { sheet, row, rows, ratio, rowTop = row / rows, rowHeight = 1 / rows } = spell.storyboard;
    const x = (number - 1) * 50;
    const y = rowHeight < 1 ? rowTop * 100 / (1 - rowHeight) : 0;
    return `<span class="folio-storyboard-frame" aria-hidden="true" style="--sheet:url('https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/spells/storyboards/${sheet}.webp');--rows:${100 / rowHeight}%;--frame-ratio:${ratio ?? (rows === 2 ? 1 : 4 / 3)};--x:${x}%;--y:${y}%"></span>`;
  };
  const cover = art ? `<img src="${escape(art.cover)}" width="360" height="180" alt="">` :
    spell.storyboard ? storyboard(2) :
    `<span class="folio-school-art" aria-hidden="true">${escape(school.icon)}</span>`;
  const sections = (parts, fallbackTitle) => parts.map(part =>
    `<div class="folio-rule-part"><h4>${escape(fallbackTitle || part.title)}</h4><p>${escape(part.text)}</p></div>`).join('');
  const limits = spell.rules.filter(part => part.title === '使用限制');
  const effects = spell.rules.filter(part => part.title !== '施術資料' && !rank.includes(part) && !limits.includes(part));
  const guideOpen = showGuides?.checked ?? false;
  const guideContent = art?.steps ?? (lesson && spell.storyboard ? `<ol class="lesson-steps">${lesson.map((step, index) => {
    const number = index + 1;
    return `<li>${storyboard(number)}
      <div><b aria-hidden="true">${number}</b><section><h4>${escape(step.title)}</h4><p>${escape(step.text)}</p></section></div></li>`;
  }).join('')}</ol>` : '<p>新版分鏡準備中。</p>');
  const button = (type, label) => `<button type="button" aria-controls="cast-${key}-${type}" aria-expanded="${type === 'guide' && guideOpen}">${icon(type)}${label}</button>`;
  return `<li>
    <div class="folio-card">
      ${cover}
      <div class="folio-info">
        <div class="folio-name"><strong>${escape(name)}</strong>${options ? `<span class="folio-mastery">${options}</span>` : ''}</div>
        <span class="folio-stats">${spell.badges.map(badge => `<span>${escape(badge)}</span>`).join('')}</span>
        <span class="folio-blurb">${escape(spell.summary)}</span>
        ${spell.hidden ? '<small>隱藏術式</small>' : ''}
      </div>
      <div class="folio-actions">${button('detail', '詳細')}${button('guide', '圖文教學')}</div>
    </div>
    <div class="folio-panel folio-rules" id="cast-${key}-detail" hidden>
      ${effects.length ? `<section class="lesson-panel"><h3>效果</h3>${sections(effects)}</section>` : ''}
      ${limits.length ? `<section class="lesson-panel"><h3>使用限制</h3><p class="folio-source-text">${escape(limits.map(part => part.text).join('\n'))}</p></section>` : ''}
      ${rank.length ? `<details class="lesson-panel folio-advance"><summary>術式進階</summary>${sections(rank)}</details>` : ''}
      <small class="folio-source">${school.gmOnly ? 'GM ONLY · ' : '術式總冊 · '}${school.name} ${school.version}${school.pending ? '（含待核定）' : ''} · 第 ${page} 頁</small>
    </div>
    <div class="folio-panel folio-lesson" id="cast-${key}-guide" ${guideOpen ? '' : 'hidden'}>
      <section class="lesson-panel"><h3>圖文教學</h3>
        <p class="folio-demonstrator">${escape(school.caster.name)} 示範</p>
        ${guideContent}
      </section>
    </div>
  </li>`;
}

function renderCaster(school) {
  const { caster } = school;
  const { portrait } = caster;
  const saved = JSON.parse(localStorage.getItem("velenka-caster:" + school.name) || "{}");
  const name = saved.name || caster.name;
  const role = saved.role || caster.temperament;
  const blurb = saved.blurb || caster.description;
  let headshot;
  if (saved.image) {
    headshot = `<img class="folio-caster-portrait" src="${saved.image}" alt="">`;
  } else if (portrait) {
    const { sheet, columns, rows, column, row, ratio = 1 } = portrait;
    const frameWidth = Math.max(1, ratio);
    const frameHeight = Math.max(1, 1 / ratio);
    const backgroundWidth = columns * frameWidth;
    const backgroundHeight = rows * frameHeight;
    const x = backgroundWidth > 1 ? (column * frameWidth + (frameWidth - 1) / 2) * 100 / (backgroundWidth - 1) : 0;
    const y = backgroundHeight > 1 ? (row * frameHeight + (frameHeight - 1) / 2) * 100 / (backgroundHeight - 1) : 0;
    headshot = `<span class="folio-caster-portrait" aria-hidden="true" style="--portrait:url('https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/spells/storyboards/${sheet}.webp');--portrait-width:${backgroundWidth * 100}%;--portrait-height:${backgroundHeight * 100}%;--portrait-x:${x}%;--portrait-y:${y}%"></span>`;
  } else {
    const portraitClass = caster.fullPortrait ? " folio-caster-full-portrait" : "";
    headshot = `<img class="folio-caster-portrait${portraitClass}" src="${escape(caster.image)}" alt="">`;
  }
  casterPanel.innerHTML = `${headshot}<form class="folio-caster-copy">
    <button type="button" class="folio-caster-edit">編輯</button>
    <h2 class="folio-caster-name">${escape(name)}</h2>
    <p class="folio-caster-role">${escape(role)}</p>
    <p class="folio-caster-blurb">${escape(blurb)}</p>
    <div class="folio-caster-fields" hidden>
      <label>名字<input name="name" value="${escape(name)}"></label>
      <label>身份<input name="role" value="${escape(role)}"></label>
      <label>簡介<textarea name="blurb">${escape(blurb)}</textarea></label>
      <label>圖片<input name="image" type="file" accept="image/*"></label>
      <button type="submit">儲存</button>
    </div>
  </form>`;
  const form = casterPanel.querySelector("form");
  casterPanel.querySelector(".folio-caster-edit").onclick = () => {
    form.querySelector(".folio-caster-fields").hidden = false;
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const next = {
      name: form.name.value.trim() || name,
      role: form.role.value.trim() || role,
      blurb: form.blurb.value.trim() || blurb,
      image: saved.image || "",
    };
    const file = form.image.files[0];
    const store = () => {
      localStorage.setItem("velenka-caster:" + school.name, JSON.stringify(next));
      renderCaster(school);
    };
    if (!file) {
      store();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      next.image = String(reader.result);
      store();
    };
    reader.readAsDataURL(file);
  };
  casterPanel.hidden = false;
}

function render() {
  const school = schools[Number(picker.value)];
  renderCaster(school);
  schoolButton.firstElementChild.textContent = school.icon;
  schoolButton.childNodes[1].nodeValue = school.name;
  filterGroup.setAttribute('aria-label', `篩選${school.name}術式`);
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));

  const spells = school.spells.filter(spell =>
    (showGuides || preview.checked || !spell.hidden) &&
    (filter === null || spell.level === (filter === 'cantrip' ? 0 : 1)));
  list.innerHTML = spells.map(spell => renderSpell(spell, school)).join('');
}

list.addEventListener('click', event => {
  const action = event.target.closest('.folio-actions button');
  if (action) {
    const expanded = action.getAttribute('aria-expanded') === 'false';
    const panel = document.getElementById(action.getAttribute('aria-controls'));
    action.setAttribute('aria-expanded', String(expanded));
    panel.hidden = !expanded;
    if (expanded) action.closest('li').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  const card = event.target.closest('.folio-card');
  if (!card) return;
  const guide = card.parentElement.querySelector('.folio-lesson');
  const guideButton = [...card.querySelectorAll('.folio-actions button')].find(button => button.getAttribute('aria-controls')?.endsWith('-guide'));
  const open = guide.hidden;
  guide.hidden = !open;
  guideButton?.setAttribute('aria-expanded', String(open));
});

schoolButton.addEventListener('click', () => {
  const opening = schoolButton.getAttribute('aria-expanded') === 'false';
  schoolButton.setAttribute('aria-expanded', String(opening));
  filterGroup.hidden = !opening;
  if (!opening && filter !== null) {
    filter = null;
    render();
  }
});
for (const button of filters) {
  button.addEventListener('click', () => {
    filter = filter === button.dataset.filter ? null : button.dataset.filter;
    render();
  });
}

async function loadCompendium() {
  const files = ['/spells/compendium.json', '/spells/wind-art.json'];
  if (showGuides) files.push('/spell-library/life-draft.json');
  const [baseSchools, art, lifeDraft] = await Promise.all(files.map(async file => {
    const response = await fetch(file);
    if (!response.ok) throw new Error(file);
    return response.json();
  }));
  schools = lifeDraft ? [...baseSchools, lifeDraft] : baseSchools;
  windArt = art;
  schools.forEach((school, index) => {
    picker.add(new Option(school.gmOnly ? `${school.name}（GM草案）` : school.name, index));
  });
  const requestedSchool = showGuides ? new URLSearchParams(location.search).get('school') : null;
  const requestedIndex = schools.findIndex(school => school.name === requestedSchool);
  picker.value = requestedIndex >= 0 ? requestedIndex : schools.findIndex(school => school.name === '風系');
  picker.disabled = false;
  const toggle = showGuides ?? preview;
  toggle.disabled = false;
  picker.addEventListener('change', () => {
    filter = null;
    render();
  });
  toggle.addEventListener('change', () => {
    if (!showGuides) {
      render();
      return;
    }
    for (const action of list.querySelectorAll('.folio-actions button:last-child')) {
      if ((action.getAttribute('aria-expanded') === 'true') !== showGuides.checked) action.click();
    }
  });
  render();
  status.hidden = true;
}

loadCompendium().catch(() => {
  status.textContent = '術式資料載入失敗，請重新整理頁面。';
});

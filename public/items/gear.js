{
  const iconFor = { "拳腳": "unarmed", "萬用刀": "pocket-knife", "木棒": "wooden-club", "雙手長劍": "greatsword" };
  const catalog = (window.VELENKA_WEAPONS || [
    { name: "拳腳", icon: "unarmed", hands: 0, info: "L0・傷害 1・破甲 0", category: "徒手", legality: "L0" },
    { name: "萬用刀", icon: "pocket-knife", hands: 1, info: "L1・傷害 1・破甲 1", category: "單手近戰", legality: "L1" },
    { name: "木棒", icon: "wooden-club", hands: 1, info: "L1・傷害 2・破甲 0", category: "單手近戰", legality: "L1" },
    { name: "雙手長劍", icon: "greatsword", hands: 2, info: "L2・傷害 3・破甲 1", category: "雙手近戰", legality: "L2" },
  ]).map((row) => ({ ...row, icon: row.icon || iconFor[row.name] || "special-item" }));
  const dialog = document.querySelector("#item-dialog");
  const form = document.querySelector("#item-form");
  const shields = previewShields;
  const savedShield = readPreviewShield();
  let heldShield = savedShield?.level ?? 0;
  let left = null;
  let right = null;
  const cardId = new URLSearchParams(location.search).get("id");
  let twoHanded = cardId || heldShield ? null : catalog[3];
  const armor = document.querySelector('#armor-select');
  const removeArmor = document.querySelector('#remove-armor');
  const details = level => {
    const shield = shields[level];
    return level ? shield.name+'・耐久 '+shield.durability+'/'+shield.durability+'（示範）・體術 −'+level+'・靈巧 −'+level : shield.name;
  };
  armor.add(new Option('尚無護甲', '0'));
  for (const [label, grades] of [['簡單護甲',[1,2,3]],['輕護甲',[4,5]],['中護甲',[6,7]],['重護甲',[8,9]]]) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const ap of grades) group.append(new Option(label + '・AP ' + ap, String(ap)));
    armor.append(group);
  }
  armor.value = '0';
  const showText = (selector, value) => { document.querySelector(selector).textContent = value; };
  function renderGear() {
    const held = [left,right].filter(Boolean);
    const used = twoHanded ? 2 : held.length + Number(heldShield !== 0);
    showText('#hand-count', '手位 ' + used + '／2');
    showText('#left-hand', twoHanded?.name || (heldShield ? shields[heldShield].name : left?.name) || '空手');
    showText('#right-hand', twoHanded?.name || right?.name || '空手');
    paintHandRemove('#left-hand', twoHanded || heldShield || left, () => {
      if (twoHanded) clearHand('雙手');
      else if (heldShield) document.querySelector('#remove-shield').click();
      else clearHand('左手');
    });
    paintHandRemove('#right-hand', twoHanded || right, () => {
      if (twoHanded) clearHand('雙手');
      else clearHand('右手');
    });
    showText('#hand-note', twoHanded ? '同一把武器・佔 2 手' : '');
    const rows = twoHanded ? [[twoHanded, '雙手']] : [[left, '左手'], [right, '右手']];
    document.querySelector('#equipped-weapons').replaceChildren(
      ...rows.map(([item, hand]) => {
        const row = element('div', '', 'gear-weapon weapon-row');
        const info = element('div', '');
        const fists = catalog.find((row) => row.name === "拳腳");
        const label = item?.name || '拳腳';
        info.append(element('strong', item?.name || '空手'), element('p', item ? [hand, item.info].filter(Boolean).join('・') : [hand, fists?.info || 'L0・傷害 1・破甲 0・距離 0'].join('・')));
        const voice = window.velenkaItemVoice?.(label);
        if (voice) {
          info.append(element('p', '物品描述', 'item-voice-label'), element('p', voice.plain, 'item-description'), element('p', voice.line, 'item-voice'));
        }
        row.append(itemImage(window.velenkaIconFor?.(label, item?.icon || 'unarmed') || item?.icon || 'unarmed'), info);
        if (item) row.append(removeButton('卸下' + item.name + '（' + hand + '）', () => clearHand(hand)));
        return row;
      })
    );
    showText('#shield-name', shields[heldShield].name);
    const changeShield = document.querySelector('#change-shield');
    changeShield.setAttribute('aria-label', '更換盾牌，目前'+shields[heldShield].name);
    changeShield.title = heldShield ? '體術 −'+heldShield+'・靈巧 −'+heldShield : '更換盾牌';
    document.querySelector('#remove-shield').hidden = !heldShield;
    drawDurability('#shield-durability','盾牌',shieldDurability,heldShield !== 0);
  }

  const shieldDurability = {current:savedShield?.current ?? 0,max:savedShield?.max ?? 0};
  const armorDurability = {current:4,max:4};
  function drawDurability(selector, label, values, equipped) {
    const target = document.querySelector(selector);
    target.replaceChildren();
    if (!equipped) return;
    const caption = element('span','耐久','durability-label');
    const inputs = ['current','max'].map(key => {
      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.value = values[key];
      input.setAttribute('aria-label',label + (key === 'current' ? '目前耐久' : '最大耐久'));
      input.addEventListener('change', () => {
        const raw = input.value.trim();
        const value = Number(raw);
        if (/^\d+$/.test(raw) && Number.isSafeInteger(value)) values[key] = value;
        values.current = Math.min(values.current,values.max);
        inputs[0].value = values.current;
        inputs[1].value = values.max;
        if (values === shieldDurability) writePreviewShield(heldShield, shieldDurability);
      });
      return input;
    });
    target.className = 'durability-field';
    target.append(caption,inputs[0],element('span','/'),inputs[1]);
  }
  function paintHandRemove(selector, held, onRemove) {
    const box = document.querySelector(selector).parentElement;
    box.querySelector('.gear-remove')?.remove();
    if (!held) return;
    box.append(removeButton('卸下' + document.querySelector(selector).textContent, onRemove));
  }
  function clearHand(hand) {
    if (hand === '雙手') twoHanded = null;
    else if (hand === '左手') left = null;
    else right = null;
    renderGear();
    document.querySelector('#pick-weapon').focus();
  }
  function removeButton(label, remove) {
    const control = button('×',remove,{'aria-label':label});
    control.className = 'gear-remove';
    return control;
  }
  document.querySelector('#remove-shield').onclick = () => {
    heldShield = 0;
    writePreviewShield(heldShield, shieldDurability);
    renderGear();
    document.querySelector('#change-shield').focus();
  };

  function chooser(title, inputs) {
    openDialog(title,inputs,'關閉',() => {});
    form.querySelector('button[type="submit"]').hidden = true;
  }
  document.querySelector('#change-shield').onclick = () => {
    const choices = element('div','','gear-choices');
    shields.forEach((shield, level) => {
      const blocked = level > 0 && (twoHanded || left);
      const option = button(details(level) + (blocked ? '・請先空出左手' : ''), () => {
        if (heldShield !== level) {
          shieldDurability.current = shields[level].durability;
          shieldDurability.max = shields[level].durability;
        }
        heldShield = level;
        writePreviewShield(heldShield, shieldDurability);
        renderGear();
        dialog.close();
      });
      option.disabled = Boolean(blocked);
      choices.append(option);
    });
    chooser('更換盾牌',[choices]);
  };

  function equip(item, hand) {
    if (item.hands === 2) {
      twoHanded = item; left = null; right = null;
    } else {
      twoHanded = null;
      if (hand === 'left') left = item.hands ? item : null;
      else right = item.hands ? item : null;
    }
    renderGear();
    dialog.close();
  }
  const regions = ['頭','軀幹','雙手','雙腳'];
  let equippedAP = 0;
  let distribution = [0,0,0,0];
  const apLimit = ap => Math.ceil(ap / regions.length);
  const sum = values => values.reduce((total, value) => total + value, 0);
  function armorStatus() {
    removeArmor.hidden = equippedAP === 0;
    drawDurability('#armor-durability','護甲',armorDurability,equippedAP !== 0);
    const summary = document.querySelector('#armor-summary');
    if (summary) summary.textContent = '';
  }
  function allocate(ap) {
    const draft = ap === equippedAP ? [...distribution] : [0,0,0,0];
    const summary = element('p','');
    const cards = element('div','','armor-allocation-grid');
    const limit = apLimit(ap);
    function draw() {
      summary.textContent = '已分配 '+sum(draft)+' / '+ap+' AP・剩餘 '+(ap-sum(draft))+'・每組上限 '+limit+' AP';
      cards.replaceChildren(...regions.map((name,i) => {
        const card = element('div','','gear-weapon');
        const minus = button('−',() => { draft[i]--; draw(); },{'aria-label':'減少'+name+'護甲'});
        const plus = button('＋',() => { draft[i]++; draw(); },{'aria-label':'增加'+name+'護甲'});
        minus.disabled = draft[i] === 0;
        plus.disabled = draft[i] >= limit || sum(draft) >= ap;
        card.append(element('span',name),minus,element('strong',draft[i]),plus);
        return card;
      }));
    }
    draw();
    openDialog('部位護甲分配',[summary,cards],'確認護甲分配',() => {
      if (ap !== equippedAP) {
        armorDurability.current = 2 * ap;
        armorDurability.max = 2 * ap;
      }
      equippedAP = ap; distribution = draft; armor.value = String(ap); armorStatus();
    });
    dialog.addEventListener('close',() => { armor.value = String(equippedAP); },{once:true});
  }
  armor.addEventListener('change',() => {
    const ap = Number(armor.value);
    if (!ap) unequipArmor();
    else if (!equippedAP) allocate(ap);
    else {
      equippedAP = ap;
      armorDurability.max = 2 * ap;
      armorDurability.current = Math.min(armorDurability.current, armorDurability.max);
      const limit = apLimit(ap);
      distribution = distribution.map((value) => Math.min(value, limit));
      let used = sum(distribution);
      for (let i = distribution.length - 1; i >= 0 && used > ap; i -= 1) {
        const cut = Math.min(distribution[i], used - ap);
        distribution[i] -= cut;
        used -= cut;
      }
      armorStatus();
    }
  });
  function unequipArmor() {
    equippedAP = 0;
    distribution = [0,0,0,0];
    armor.value = '0';
    armorStatus();
  }
  removeArmor.addEventListener('click', () => {
    unequipArmor();
    armor.focus();
  });
  armorStatus();
  document.querySelector('#pick-weapon').addEventListener('click', () => {
    const hand = document.createElement('select');
    hand.add(new Option('右手','right'));
    hand.add(new Option('左手','left'));
    const category = document.createElement("select");
    for (const name of ["全部類別", ...new Set(catalog.map((item) => item.category).filter(Boolean))]) {
      category.add(new Option(name, name));
    }
    const legality = document.createElement("select");
    for (const name of ["全部合法程度", ...new Set(catalog.map((item) => item.legality).filter(Boolean))]) {
      legality.add(new Option(name, name));
    }
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = '輸入武器名稱';
    const choices = element('div','','gear-choices');
    function drawChoices() {
      choices.replaceChildren();
      for (const item of catalog) {
        if (category.value !== "全部類別" && item.category !== category.value) continue;
        if (legality.value !== "全部合法程度" && item.legality !== legality.value && !(item.legality === "L3-L4" && (legality.value === "L3" || legality.value === "L4"))) continue;
        if (!item.name.includes(search.value.trim())) continue;
        const other = hand.value === 'left' ? right : left;
        const reason = item.hands === 2 && (heldShield || other)
          ? '請先空出另一隻手'
          : item.hands === 1 && hand.value === 'left' && heldShield ? '請先卸下盾牌' : '';
        const name = item.hands ? item.name : '空手（卸下武器）';
        const row = button(name+'・'+item.info+(reason ? '・'+reason : ''),() => equip(item,hand.value));
        row.prepend(itemImage(window.velenkaIconFor?.(item.name, item.icon) || item.icon));
        row.disabled = Boolean(reason);
        choices.append(row);
      }
      if (!choices.children.length) choices.textContent = '找不到符合的武器。';
    }
    search.oninput = category.onchange = legality.onchange = drawChoices;
    drawChoices();
    chooser('選擇武器',[field('手位',hand),field('類別',category),field('合法程度',legality),field('搜尋武器',search),choices]);
  });
  function syncShield() {
    const saved = readPreviewShield();
    heldShield = saved?.level ?? 0;
    shieldDurability.current = saved?.current ?? 0;
    shieldDurability.max = saved?.max ?? 0;
    if (heldShield) {
      left = null;
      twoHanded = null;
    }
    renderGear();
  }
  window.addEventListener('storage', event => {
    if (!event.key || event.key === previewShieldKey) syncShield();
    else if (event.key.includes('-axis-')) renderGear();
  });
  document.addEventListener('velenka-profile', () => renderGear());
  window.addEventListener('pageshow', event => { if (event.persisted) syncShield(); });
  renderGear();
}

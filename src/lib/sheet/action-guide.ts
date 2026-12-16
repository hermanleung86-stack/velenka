export type ActionGuideItem = { name: string; about: string };
export type ActionGuideGroup = { attr: string; about: string; actions: ActionGuideItem[] };

export const ACTION_GUIDE: ActionGuideGroup[] = [
  {
    attr: "體術",
    about: "力氣、耐力和近身對抗。跑、搬、打、撐，都看這一項。",
    actions: [
      { name: "近戰格鬥", about: "用拳頭、刀或近身武器打。" },
      { name: "運動/推拉", about: "跑、跳、搬，或把東西推開。" },
      { name: "擒抱/控制", about: "抓住人，或把人按住不讓動。" },
      { name: "耐力/承受", about: "瀕死、撞擊、疲勞和惡劣環境。不拿來格擋，也不改變最大生命。" },
    ],
  },
  {
    attr: "靈巧",
    about: "手法、平衡和精細動作。閃、偷、開鎖、用巧勁。",
    actions: [
      { name: "閃避/反應", about: "躲開攻擊和突然發生的事。" },
      { name: "潛行/躲藏", about: "不被發現地走，或藏起來。" },
      { name: "巧手/喬裝", about: "開鎖、扒竊，或裝成另一個人。" },
      { name: "射擊/投擲", about: "遠距離打中目標。" },
    ],
  },
  {
    attr: "感知",
    about: "眼、耳、鼻和現場細節。先發現不對勁的人。",
    actions: [
      { name: "搜查/痕跡", about: "找線索，看現場留下了什麼。" },
      { name: "觀察/聆聽", about: "注意眼前和耳邊的細節。" },
      { name: "閱讀氣氛", about: "感覺這個房間的人，氣氛不對。" },
      { name: "危險/預感", about: "還沒看到，就覺得要出事。" },
    ],
  },
  {
    attr: "社交",
    about: "說話、讀人和帶動別人。讓人信你、幫你、讓路。",
    actions: [
      { name: "取悅/信任", about: "讓人喜歡你，或願意相信你。" },
      { name: "騙術/表演", about: "說謊、演戲、把假的說成真的。" },
      { name: "引導/交涉", about: "談條件，把對話帶去你要的方向。" },
      { name: "打動/領導", about: "鼓舞別人，或讓人跟著你。" },
    ],
  },
  {
    attr: "知識",
    about: "讀書、道理和專業。知道規則、歷史、機器怎麼運作。",
    actions: [
      { name: "分析/道理", about: "把事情拆開，講得通。" },
      { name: "法律/科技", about: "法條、程序、機器和城裡的規矩。" },
      { name: "勢力/傳聞", about: "誰掌權，街上正在傳什麼。" },
      { name: "神秘/另類", about: "怪事、儀式，和不寫在教科書上的知識。" },
    ],
  },
  {
    attr: "精神",
    about: "意志和專注。痛、怕、壓力來的時候還能不能做。",
    actions: [
      { name: "專注/抵抗", about: "扛住恐懼、疼痛或精神上的壓迫。" },
      { name: "殘酷/脅逼", about: "用狠的手段嚇人或逼人。" },
      { name: "直覺/回憶", about: "忽然想起，或憑感覺知道。" },
      { name: "安撫/激勵", about: "讓人冷靜，或把人撐起來。" },
    ],
  },
];

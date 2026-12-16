export const SKILL_TONES = ["背景", "正", "半", "負"] as const;
export type SkillTone = (typeof SKILL_TONES)[number];

export type StratumSkill = { name: string; desc: string; tone: SkillTone };
export type StratumSkillBook = { id: string; skills: StratumSkill[] };

const skill = (tone: SkillTone, name: string, desc: string): StratumSkill => ({ tone, name, desc });

export const DEFAULT_STRATUM_SKILLS: StratumSkillBook[] = [
  {
    id: "noble",
    skills: [
      skill("背景", "貴族", "貴族是城市功臣的後代，你們非常注重形象。雖然家境未必富有，但卻擁有一些特權是錢買不到的。"),
      skill("正", "特權", "官員、執法隊和很多人面對你的時候，會比較包容和遷就，特別在貴族區。"),
      skill("正", "門生", "主動技能：每場一次，以家族的名義要求一項不違法的小方便。引薦、放行、賒欠等等。"),
      skill("半", "貴不可言", "你的貴氣難以隱藏，別人很容易感覺到你的不平凡。"),
      skill("負", "家族壓力", "家族要求你在外維持「好人」的人設。醜聞或過度暴力會增加壓力。"),
    ],
  },
  {
    id: "elite",
    skills: [
      skill("背景", "菁英", "菁英大多是學者、醫師、天文觀測師、城防工程師與歷史檔案員。金錢對他們意義不大，他們追求進步、發現與真理，也容易看不起人，即使對方是貴族。"),
      skill("正", "專家", "一般市民會特別容易相信你的理論，即使你在吹牛。"),
      skill("正", "詭辯", "道理或欺瞞檢定失敗時，可以嘗試詭辯一次，有機會重新檢定或自動成功。"),
      skill("半", "禁忌吸引力", "你特別容易發現禁忌，也會被拉去研究。未知是難以忍耐的。"),
      skill("負", "求知欲", "知識檢定失敗，或拒絕知識檢定，會增加壓力。"),
    ],
  },
  {
    id: "official",
    skills: [skill("背景", "官員", "你在衙門和文書裡長大。程序、印章和誰批了字，你比街上的人清楚。")],
  },
  {
    id: "rich",
    skills: [
      skill("背景", "香戶", "老城區有很多靈廟，在這裡長大的人比較迷信。這不代表你是狂信徒，但你從小聽過不少特殊事情。"),
      skill("正", "迷信", "你對神秘學，和部分神秘存在或信徒溝通時，難度降低一級。"),
      skill("正", "靈媒", "主動技能：每場一次，可以問「靈」一個問題。靈會按喜好回應，信不信、能不能理解是你的事。"),
      skill("半", "神秘引力", "你會更吸引特殊存在或特殊人物的注意，好壞參半。"),
      skill("負", "禁止傳播", "禁忌不能向外人提起。每對一個新的人談及神秘學，會增加壓力。"),
    ],
  },
  {
    id: "army",
    skills: [skill("背景", "軍隊", "你在隊伍裡長大或服役。命令、隊列和邊界上的危險，比城裡的閒話實在。")],
  },
  {
    id: "enforcer",
    skills: [skill("背景", "執法隊", "你站在官面和街上之間。徽章能開門，也能讓人閉嘴。")],
  },
  {
    id: "hill",
    skills: [
      skill("背景", "山民", "山民住在深山或郊外。成長環境比較危險，常接觸大自然，學問上和城裡人差一截。"),
      skill("正", "動物親和", "動物對你比較親近。對牠們的善意社交，難度減少一等級。"),
      skill("正", "野獸直覺", "主動技能：每場一次，直覺或危機感知失敗後，可再檢定一次。"),
      skill("半", "山村野人", "很容易被看出來歷，尤其是其他山民。和大自然有關的知識判定可向 GM 要求加成。"),
      skill("負", "自由", "身體自由被限制會令你壓力增加。"),
    ],
  },
  {
    id: "poor",
    skills: [
      skill("背景", "貧民", "貧民沒有投票權，生存環境惡劣。貧民區裡黑幫或邪教比執法隊或官員更可靠。政府人員對貧民態度較差。"),
      skill("正", "流氓", "在貧民區使用潛行、躲藏、勢力知識或交涉時，難度降低。"),
      skill("正", "義氣", "主動技能：每場一次，可以找一個貧民幫忙做簡單的事。在貧民區可以找數個。事後要還人情。"),
      skill("半", "底層", "官員和執法隊對你不太友善，也會懷疑你。黑幫或邪教等貧民組織則相反。"),
      skill("負", "仇富", "接受富人或貴族（包括隊友）的幫助會增加壓力。"),
    ],
  },
  {
    id: "inhuman",
    skills: [skill("背景", "非人類", "你不是城裡普通的人。外表或來歷會讓人先看第二眼。")],
  },
  {
    id: "common",
    skills: [skill("背景", "平民", "你是城裡最多的那種人。沒有家徽，日子靠自己過。")],
  },
];

function toneOf(value: unknown): SkillTone {
  return SKILL_TONES.includes(value as SkillTone) ? (value as SkillTone) : "正";
}

export function cleanStratumSkills(raw: unknown): StratumSkillBook[] {
  const source = Array.isArray(raw) ? raw : DEFAULT_STRATUM_SKILLS;
  const books: StratumSkillBook[] = [];
  for (const row of source) {
    if (!row || typeof row !== "object") continue;
    const id = String((row as { id?: unknown }).id ?? "").trim().slice(0, 24);
    if (!id || books.some((book) => book.id === id)) continue;
    const skillsRaw = (row as { skills?: unknown }).skills;
    const skills: StratumSkill[] = [];
    if (Array.isArray(skillsRaw)) {
      for (const item of skillsRaw) {
        if (!item || typeof item !== "object") continue;
        const name = String((item as { name?: unknown }).name ?? "").trim().slice(0, 16);
        if (!name) continue;
        skills.push({
          name,
          desc: String((item as { desc?: unknown }).desc ?? "").trim().slice(0, 240),
          tone: toneOf((item as { tone?: unknown }).tone),
        });
        if (skills.length >= 12) break;
      }
    }
    books.push({ id, skills });
    if (books.length >= 16) break;
  }
  return books.length ? books : DEFAULT_STRATUM_SKILLS.map((book) => ({ ...book, skills: book.skills.map((item) => ({ ...item })) }));
}

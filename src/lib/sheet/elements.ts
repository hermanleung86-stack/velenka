import type { Character, Spell } from "./types.ts";
import { SPELL_EXTRA } from "./spell-extra.ts";

export type ElementSkill = {
  name: string;
  desc: string;
  quick: string;
  expert: string;
  advanced?: string;
  harm?: string;
  /** 施法檢定。空的就用角色的元素熟練。 */
  cast?: string;
  /** 消耗，例如 1 電力。 */
  cost?: string;
  /** 距離：鄰近、近距離、中、長、極長。 */
  reach?: string;
};

export const SPELL_REACH = ["鄰近", "近距離", "中", "長", "極長"] as const;

export function spellReach(value: string | undefined) {
  const text = (value ?? "").trim();
  if (text === "短" || text === "短距離") return "近距離";
  return text;
}

export type ElementSchool = {
  name: string;
  icon: string;
  hint: string;
  positive: string;
  negative: string;
  cantrips: ElementSkill[];
  spells: ElementSkill[];
};

let spellBook: ElementSchool[] | null = null;

export function activeElements(): ElementSchool[] {
  return spellBook && spellBook.length > 0 ? spellBook : ELEMENTS;
}

export function installSpellBook(rows: ElementSchool[] | null | undefined) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  spellBook = rows;
}

export function fillSpell(skill: ElementSkill): ElementSkill {
  const extra = SPELL_EXTRA[skill.name.trim()];
  const stored = skill.advanced?.trim() || "";
  const curated = extra?.advanced?.trim() || "";
  const advanced = curated && stored.length + 8 < curated.length ? curated : stored || curated;
  return {
    ...skill,
    advanced,
    harm: skill.harm?.trim() || extra?.harm || "",
  };
}

export function elementSkill(name: string): ElementSkill | null {
  for (const school of activeElements()) {
    const row = [...school.cantrips, ...school.spells].find((item) => item.name === name);
    if (row) return fillSpell(row);
  }
  return null;
}

/** 技能表 schools. Names match column B so the sheet formula FILTER stays valid. */
export const ELEMENTS: ElementSchool[] = [
  {
    "name": "電",
    "icon": "⚡",
    "hint": "提示：通電，干擾都需要使用電力儲備， 記得多充電。",
    "positive": "高執行力",
    "negative": "急躁",
    "cantrips": [
      {
        "name": "指電",
        "desc": "手指發出微量可見電流",
        "quick": "",
        "expert": ""
      },
      {
        "name": "慢充",
        "desc": "非常慢速為電池充電",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "傳電",
        "desc": "快速充電1格 或 輸送電力1格",
        "quick": "極速注入電力",
        "expert": "最大電池+1"
      },
      {
        "name": "通電",
        "desc": "使用1-3電力：單手接觸目標注入電流，可麻痹",
        "quick": "短暫通電",
        "expert": "雙手都可2x機會"
      },
      {
        "name": "電感",
        "desc": "感應自己為方圓中範圍全部電力",
        "quick": "小範圍探測",
        "expert": "最大電池+1"
      },
      {
        "name": "干擾",
        "desc": "使用1電力：干擾中距離電子設備到遭遇結束",
        "quick": "1回合干擾",
        "expert": "可以過載爆炸"
      }
    ]
  },
  {
    "name": "水",
    "icon": "💧",
    "hint": "提示：接近所有術式都需要水，但不一定要自製的水",
    "positive": "圓滑",
    "negative": "優柔寡斷",
    "cantrips": [
      {
        "name": "水槍",
        "desc": "可以從手指射出小水流",
        "quick": "",
        "expert": ""
      },
      {
        "name": "引水",
        "desc": "操控近距離非常小量水流",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "造水",
        "desc": "製造一桶水數量的水5+公升",
        "quick": "1公升水",
        "expert": "改爲3桶水"
      },
      {
        "name": "控水",
        "desc": "控制水快速移動，水量大可AOE",
        "quick": "擊退位移無傷害",
        "expert": "增加擊倒效果"
      },
      {
        "name": "水感",
        "desc": "感應自己為方圓中範圍全部水源",
        "quick": "小範圍探測",
        "expert": "分辨血，油等等"
      },
      {
        "name": "水霧",
        "desc": "影響小範圍視力2回合",
        "quick": "1回合",
        "expert": "改爲3回合"
      }
    ]
  },
  {
    "name": "土",
    "icon": "⛰️",
    "hint": "提示：不同技能配搭可以令地形可以玩出不少花樣。",
    "positive": "沉穩",
    "negative": "固執",
    "cantrips": [
      {
        "name": "養分",
        "desc": "身體接觸地面泥土，可極慢速度吸收養分",
        "quick": "",
        "expert": ""
      },
      {
        "name": "不染",
        "desc": "可以隨意移除身上泥土",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "震感",
        "desc": "感應自己為方圓中範圍全部地震",
        "quick": "小範圍探測",
        "expert": "感受地底和礦石"
      },
      {
        "name": "地形",
        "desc": "可改變小範圍地形， 以15cm上，落或變形",
        "quick": "極小範圍數cm",
        "expert": "改爲30cm"
      },
      {
        "name": "承壓",
        "desc": "小範圍地面的承壓能力，大幅上升或下降",
        "quick": "改變自己踩踏點",
        "expert": "dc+2"
      },
      {
        "name": "土墻",
        "desc": "近距離拉起1人大土墻， 有3血量",
        "quick": "1血量",
        "expert": "足夠3人躲避"
      }
    ]
  },
  {
    "name": "火",
    "icon": "🔥",
    "hint": "提示：熱觸可以點燃易燃物。 噴射可以使用在場合。",
    "positive": "熱情",
    "negative": "易怒",
    "cantrips": [
      {
        "name": "火苗",
        "desc": "手中生出小火苗",
        "quick": "",
        "expert": ""
      },
      {
        "name": "溫熱",
        "desc": "令接觸物升溫",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "閃焰",
        "desc": "强光做成目盲1回合可脫離戰鬥",
        "quick": "dc-5",
        "expert": "改爲2回合"
      },
      {
        "name": "熱觸",
        "desc": "單手接觸物或人快速加熱做成燒傷",
        "quick": "一霎那高溫",
        "expert": "改爲雙手"
      },
      {
        "name": "噴射",
        "desc": "生成噴射器增加直綫移動力或位移",
        "quick": "一霎那推進",
        "expert": "不需直綫"
      },
      {
        "name": "熱感",
        "desc": "感應自己為方圓中範圍全部熱源",
        "quick": "小範圍探測",
        "expert": "餘溫軌跡"
      }
    ]
  },
  {
    "name": "風",
    "icon": "💨",
    "hint": "提示：移動力是真的很高，但控制聲音可能也很好玩。",
    "positive": "不拘一格",
    "negative": "極難受控",
    "cantrips": [
      {
        "name": "微風",
        "desc": "控制微風吹動，包括自己的衣服和髮型飄動",
        "quick": "",
        "expert": ""
      },
      {
        "name": "漂浮",
        "desc": "令自己原地浮起10~20厘米",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "風壓",
        "desc": "限制指定中距離區域全部人的移動，回避力和遠程攻擊",
        "quick": "一次性",
        "expert": "dc+/-2"
      },
      {
        "name": "移動",
        "desc": "自己移動/跳躍+2，或可以令指定物品移動力增加",
        "quick": "改爲+1",
        "expert": "改爲自願目標"
      },
      {
        "name": "風感",
        "desc": "感應自己為方圓中範圍風的流動",
        "quick": "小範圍探測",
        "expert": "感受到輕呼吸"
      },
      {
        "name": "聲控",
        "desc": "禁止或中距離傳送聲音",
        "quick": "屏蔽主行動聲音",
        "expert": "改爲遠距離"
      }
    ]
  },
  {
    "name": "冰",
    "icon": "❄️",
    "hint": "提示：有提前準備的話可能會令很多事情容易很多。",
    "positive": "冷靜",
    "negative": "冷酷",
    "cantrips": [
      {
        "name": "寒氣",
        "desc": "自己的體溫降到最低和自帶寒氣",
        "quick": "",
        "expert": ""
      },
      {
        "name": "冰塊",
        "desc": "可以製作少量冰塊",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "冰錮",
        "desc": "中距小位置結冰阻礙物品2回合",
        "quick": "1回合",
        "expert": "改爲3回合"
      },
      {
        "name": "塑形",
        "desc": "生成冰塊並塑形，有水產量大增",
        "quick": "非常小型物品",
        "expert": "中型冰墻樓梯等"
      },
      {
        "name": "凍滯",
        "desc": "目標受大量寒氣影響變遲緩2回合",
        "quick": "1回合",
        "expert": "改爲2回合"
      },
      {
        "name": "結冰",
        "desc": "令目標小範圍開始結冰",
        "quick": "非常小範圍",
        "expert": "對水的效果陪增"
      }
    ]
  },
  {
    "name": "機械",
    "icon": "🤖",
    "hint": "提示：恭喜你，就算你是一個垃圾也會有大財團招募你。",
    "positive": "追求效率",
    "negative": "情感淡薄",
    "cantrips": [
      {
        "name": "障感",
        "desc": "感知故障範圍",
        "quick": "",
        "expert": ""
      },
      {
        "name": "溝通",
        "desc": "可以與機械之魂溝通",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "替換",
        "desc": "臨時術力替換機器組件維持2回合",
        "quick": "1回合",
        "expert": "維持到遭遇結束"
      },
      {
        "name": "機獸",
        "desc": "組合出半人大小機械獸，2血1護甲",
        "quick": "2回合",
        "expert": "成人大小+2血"
      },
      {
        "name": "拼裝",
        "desc": "將機械材料拼成質量有限小型裝置",
        "quick": "簡單工具",
        "expert": "質量更好"
      },
      {
        "name": "過載",
        "desc": "令機械過載爆炸",
        "quick": "小型",
        "expert": "增加倒地效果"
      }
    ]
  },
  {
    "name": "植物",
    "icon": "🌱",
    "hint": "提示：記得支持綠化環境，畢竟你需要它們。",
    "positive": "愛護自然",
    "negative": "討厭浪費",
    "cantrips": [
      {
        "name": "感知",
        "desc": "接觸植物時可以瞭解植物的健康情況",
        "quick": "",
        "expert": ""
      },
      {
        "name": "香氣",
        "desc": "可以散發迷人的香氣",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "生長",
        "desc": "使植物瘋狂生長，具體效果看情況，可以自行查詢",
        "quick": "快速變大一點",
        "expert": "快速生長"
      },
      {
        "name": "命轉",
        "desc": "和植物之間生命力轉移",
        "quick": "生命危急",
        "expert": "恢復力增强"
      },
      {
        "name": "變形",
        "desc": "令植物改變形態成爲其他耐久度不高的東西",
        "quick": "小物品",
        "expert": "耐久度提升"
      },
      {
        "name": "藤曼",
        "desc": "用植物的藤曼嘗試控制最多3個目標， 對大型目標劣勢但可以嘗試2次",
        "quick": "1目標",
        "expert": "改爲5名"
      }
    ]
  },
  {
    "name": "重力",
    "icon": "🪐",
    "hint": "提示：你雖然不可以雪中送炭， 但你可以落井下石。",
    "positive": "大局觀強",
    "negative": "控制慾強",
    "cantrips": [
      {
        "name": "魔術",
        "desc": "操控數個小型黑色球體移動",
        "quick": "",
        "expert": ""
      },
      {
        "name": "調節",
        "desc": "短暫讓自身或近距離目標的重力變高或低一點點",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "重力",
        "desc": "控制自身或物體上升或下降速度",
        "quick": "減速下降",
        "expert": "3個自願目標"
      },
      {
        "name": "偏離",
        "desc": "反應：靠近自己或同伴的實體攻擊會偏離軌道一點， +2回避結果",
        "quick": "被擊中前使用",
        "expert": "改爲中型"
      },
      {
        "name": "不倒",
        "desc": "反應：自己雙脚會固定位置，不能位移，防禦會優勢",
        "quick": "免疫位移",
        "expert": "防禦優勢x2"
      },
      {
        "name": "壓制",
        "desc": "將目標往地面壓下，看情況做成不同效果",
        "quick": "目標跳時候用",
        "expert": "地面倒地，dc+4"
      }
    ]
  },
  {
    "name": "光",
    "icon": "🟡",
    "hint": "提示：你可以治療的不只有同伴呢。",
    "positive": "光明正大",
    "negative": "公平公正",
    "cantrips": [
      {
        "name": "射燈",
        "desc": "製作只朝單一方向射出的光源",
        "quick": "",
        "expert": ""
      },
      {
        "name": "顯痕",
        "desc": "使字跡、細痕更容易被看見",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "閃光",
        "desc": "目標視力行動或威脅時劣勢2回合",
        "quick": "1回合",
        "expert": "回合+1"
      },
      {
        "name": "柔光",
        "desc": "緩和症狀，對目標信任優勢",
        "quick": "安撫精神",
        "expert": "治癒1傷"
      },
      {
        "name": "光標",
        "desc": "中距離標記目標發光到遭遇結束",
        "quick": "1回合不能潛行",
        "expert": "24小時"
      },
      {
        "name": "顯隱",
        "desc": "短暫光學隱形或令目標顯型",
        "quick": "隱形1回合",
        "expert": "移動不會現身"
      }
    ]
  },
  {
    "name": "暗",
    "icon": "🌑",
    "hint": "提示：黑暗會爲你帶來優勢，或很大優勢。",
    "positive": "警覺性高",
    "negative": "陰沉多疑",
    "cantrips": [
      {
        "name": "抑光",
        "desc": "讓小光源瞬間變弱",
        "quick": "",
        "expert": ""
      },
      {
        "name": "藏形",
        "desc": "使表情&污跡或小細節變得不明顯",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "融暗",
        "desc": "處於深暗時，移動攻擊潛行優勢",
        "quick": "立刻失去蹤影",
        "expert": "忽略看不清懲罰"
      },
      {
        "name": "留影",
        "desc": "留影子可在 3 次移動距離內傳送",
        "quick": "1移動範圍",
        "expert": "最多2個影子"
      },
      {
        "name": "黑域",
        "desc": "小範圍全黑2回合",
        "quick": "1回合黑暗",
        "expert": "回合+1你能看見"
      },
      {
        "name": "影刺",
        "desc": "從你的影子突襲近距離目標，並留下一個標記，你可以1分鐘内知道目標位置",
        "quick": "沒有標記",
        "expert": "背刺+1傷害"
      }
    ]
  },
  {
    "name": "毒",
    "icon": "🧪",
    "hint": "提示：A+B=虛弱，A+C=嘔吐，B+C=劇毒，A+B+C=麻痹",
    "positive": "很有耐心",
    "negative": "迴避問題",
    "cantrips": [
      {
        "name": "驅蟲",
        "desc": "散發極淡氣息驅趕小蟲",
        "quick": "",
        "expert": ""
      },
      {
        "name": "變味",
        "desc": "使小口食物或液體變味",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "解毒",
        "desc": "緩和輕度中毒或刺激狀態",
        "quick": "延後到遭遇后",
        "expert": "中度中毒"
      },
      {
        "name": "A毒",
        "desc": "預先使用， 次數2",
        "quick": "1次",
        "expert": "次數+1"
      },
      {
        "name": "B毒",
        "desc": "預先使用， 次數2",
        "quick": "1次",
        "expert": "次數+1"
      },
      {
        "name": "C毒",
        "desc": "預先使用， 次數2",
        "quick": "1次",
        "expert": "次數+1"
      }
    ]
  },
  {
    "name": "召喚",
    "icon": "🦖",
    "hint": "提示：你的契約獸是你的朋友， 你不會用來擋刀的。。。對吧？",
    "positive": "重情重義",
    "negative": "控制慾強",
    "cantrips": [
      {
        "name": "召喚",
        "desc": "喚出或收回 你的契約獸",
        "quick": "",
        "expert": ""
      },
      {
        "name": "簡單指令",
        "desc": "讓你的契約獸去做一件非常簡單的事情或基本攻擊（例如跑腿)",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "肉盾",
        "desc": "下一次受傷害時候可以選擇讓獸瞬間出現承受對你的攻擊",
        "quick": "跟主動作一樣",
        "expert": "防禦狀態"
      },
      {
        "name": "進級指令",
        "desc": "下達複雜的戰術指示（例如持續攻擊一個目標）",
        "quick": "跟主動作一樣",
        "expert": "優勢"
      },
      {
        "name": "强化",
        "desc": "召喚獸 體型變大一個size 到送回或消失或24小時爲止。 Size 影響威嚇，制服 和 傷害（稍微）",
        "quick": "一次性",
        "expert": "强化更強"
      },
      {
        "name": "獸威",
        "desc": "藉由召喚獸施展優勢威嚇",
        "quick": "優勢-2",
        "expert": "範圍威嚇"
      }
    ]
  },
  {
    "name": "想象",
    "icon": "🦄",
    "hint": "提示：你越信伴生者是真的，它會越强， 但其他會越弱。",
    "positive": "信念堅定",
    "negative": "喪失理性",
    "cantrips": [
      {
        "name": "伴生",
        "desc": "喚出自身強烈相信真實的生物",
        "quick": "",
        "expert": ""
      },
      {
        "name": "來歷",
        "desc": "為伴生體建立關係與設定背景",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "視覺",
        "desc": "與伴生共享視力或聽力",
        "quick": "1回合",
        "expert": "更遠"
      },
      {
        "name": "後備",
        "desc": "召喚主伴生以外的額外幻想生物",
        "quick": "2回合",
        "expert": "2個"
      },
      {
        "name": "强化",
        "desc": "對幻想生物施加固定方向強化",
        "quick": "一次性",
        "expert": "選2個"
      },
      {
        "name": "入戲",
        "desc": "憑空變出不離手且無殺傷力的擬真小道具",
        "quick": "小物品",
        "expert": "效果增加"
      }
    ]
  },
  {
    "name": "幻",
    "icon": "🌀",
    "hint": "提示：甜蜜的味道...真是令人懷念呀...",
    "positive": "親和力強",
    "negative": "表裏不一",
    "cantrips": [
      {
        "name": "殘影",
        "desc": "身側產生一瞬無聲假影",
        "quick": "",
        "expert": ""
      },
      {
        "name": "耳邊",
        "desc": "極近距離的人聽到一兩字的假聲",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "顯影",
        "desc": "在中距離製造可見的動態假影像2回合",
        "quick": "一瞬間",
        "expert": "難以分辨"
      },
      {
        "name": "配音",
        "desc": "遠距離指定方位發出假聲音最多2回合",
        "quick": "近距離",
        "expert": "難以分辨"
      },
      {
        "name": "甜蜜",
        "desc": "勾起目標過去的甜蜜回憶，部分社交行動會有優勢2回合",
        "quick": "1回合",
        "expert": "3回合"
      },
      {
        "name": "氣味",
        "desc": "中距離製造氣味2回合",
        "quick": "1回合",
        "expert": "複雜氣味"
      }
    ]
  },
  {
    "name": "聲",
    "icon": "📢",
    "hint": "提示：忽近忽遠， 這只是其中一種可能性",
    "positive": "共鳴（共情）",
    "negative": "多話",
    "cantrips": [
      {
        "name": "耳語",
        "desc": "將聲音壓縮成一束，傳遞給短距離一個目標",
        "quick": "",
        "expert": ""
      },
      {
        "name": "變聲秀",
        "desc": "瞬間切換自己的嗓音（小孩、老人、機器人、etc）但不改變語言內容，持續一句話的時間。",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "聲音濾鏡",
        "desc": "說話聲變得清晰，噪音被過濾。聆聽檢定獲得優勢",
        "quick": "",
        "expert": ""
      },
      {
        "name": "音波震盪",
        "desc": "讓目標短暫失神，下2次我方攻擊會獲得優勢",
        "quick": "",
        "expert": ""
      },
      {
        "name": "距離錯覺",
        "desc": "讓近處的聲音聽起來像從遠處傳來，反之亦然",
        "quick": "",
        "expert": ""
      },
      {
        "name": "回聲定位",
        "desc": "感應自己為方圓中範圍的所有實體大概位置和形狀",
        "quick": "",
        "expert": ""
      }
    ]
  },
  {
    "name": "變化",
    "icon": "🫠",
    "hint": "提示：你還記得自己原本是怎樣的嗎？",
    "positive": "適應力强",
    "negative": "失去自我",
    "cantrips": [
      {
        "name": "食指微調",
        "desc": "可以將食指稍微改變形狀和硬度成爲基礎工具（例如螺絲刀）",
        "quick": "",
        "expert": ""
      },
      {
        "name": "髮型改變",
        "desc": "可以隨意改變自己髮型， 不需要其他物品",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "局部變化",
        "desc": "變化身體一個部位，獲得一個技能的優勢（需要合理和解釋）並進行一個檢定",
        "quick": "",
        "expert": ""
      },
      {
        "name": "偽裝面容",
        "desc": "近距離觀察目標一分鐘，可以複製其五官與臉型 一小時",
        "quick": "",
        "expert": ""
      },
      {
        "name": "臟器微移",
        "desc": "每場一次：（反應動作）：受傷害時讓內臟稍微挪移。該次傷害減到1",
        "quick": "",
        "expert": ""
      },
      {
        "name": "膚質迷彩",
        "desc": "與周圍環境融為一體。靜止不動時較難發現",
        "quick": "",
        "expert": ""
      }
    ]
  },
  {
    "name": "記憶",
    "icon": "💭",
    "hint": "提示：玩弄別人的記憶。。。對方應該會很生氣的吧",
    "positive": "感恩",
    "negative": "傷痛停滯",
    "cantrips": [
      {
        "name": "短效備忘",
        "desc": "在腦中同時記住不超過20字的訊息，直到下次使用",
        "quick": "",
        "expert": ""
      },
      {
        "name": "既視感植入",
        "desc": "讓他對你接下來說的話產生「好像在哪聽過」的錯覺",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "記憶讀取",
        "desc": "對一名願意配合（或失去意識）的目標，深度讀取其一段記憶。有機會獲得一條有價值線索。",
        "quick": "",
        "expert": ""
      },
      {
        "name": "記憶模糊",
        "desc": "觸碰目標皮膚，使其過去一小段時間內的記憶產生霧狀模糊，一段時間后目標會清醒",
        "quick": "",
        "expert": ""
      },
      {
        "name": "情緒殘影",
        "desc": "觸碰目標皮膚，新增一小段記憶， 對方短時間后就會醒悟，并且有機會極度憤怒",
        "quick": "",
        "expert": ""
      },
      {
        "name": "關鍵字喚醒",
        "desc": "對被你術式影響過的目標，使其短暫愣住1回合， 1個目標最多一次",
        "quick": "",
        "expert": ""
      }
    ]
  },
  {
    "name": "預言",
    "icon": "🔮",
    "hint": "提示：想控制預知系能力者的勢力真的很多， 亂暴露自己能力後果可以很嚴重的哦",
    "positive": "客觀視角",
    "negative": "宿命消極",
    "cantrips": [
      {
        "name": "作弊直覺",
        "desc": "使用后你猜拳或猜銀幣之類的小游戲很容易勝出",
        "quick": "",
        "expert": ""
      },
      {
        "name": "輕重之秤",
        "desc": "拿起2個物品， 你可以預測（問GM）今天那個道具會比較有用（主觀答案）（別爭議）",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "閃避預讀",
        "desc": "反應： 當被單一攻擊鎖定時，可以看見攻擊軌跡。該次閃避判定獲得優勢。",
        "quick": "",
        "expert": ""
      },
      {
        "name": "窺視未來",
        "desc": "額外付出1生命： 暗地裏問一個關於今天任務的問題（清晰一點），你會知道（是/不是/不重要/不關事），但你不能以任何方式提示或誘導你的隊友關於這個答案，不然會遭受天譴！！！ 每次使用消耗加倍",
        "quick": "",
        "expert": ""
      },
      {
        "name": "危機氣味",
        "desc": "進入一個房間或小空間時可以主動使用，你會知道「這個地方安全／有些危險／極度致命」的籠統危險等級。不解釋（別爭議）",
        "quick": "",
        "expert": ""
      },
      {
        "name": "交涉預感",
        "desc": "使用後立刻對目標利益交涉，進行的時候，你會知道“如果這樣說”你的成功率是多少",
        "quick": "",
        "expert": ""
      }
    ]
  },
  {
    "name": "生命",
    "icon": "❤️",
    "hint": "提示：千年前永生教統治瓦倫卡區域時候的術法。。。是禁忌的知識",
    "positive": "耐心",
    "negative": "沒時間觀念",
    "cantrips": [
      {
        "name": "吸收",
        "desc": "接下來半小時只要殺死目標就可以吸收目標的生命能量",
        "quick": "",
        "expert": ""
      },
      {
        "name": "綠眼",
        "desc": "眼睛發出綠色光芒，小心使用？",
        "quick": "",
        "expert": ""
      }
    ],
    "spells": [
      {
        "name": "永生",
        "desc": "把生命能量轉化成爲生命力？",
        "quick": "",
        "expert": ""
      },
      {
        "name": "治療",
        "desc": "用生命力治療自己傷勢",
        "quick": "",
        "expert": ""
      },
      {
        "name": "燃燒",
        "desc": "接觸目標去吸收目標的體力， 目標會進入短暫虛弱",
        "quick": "",
        "expert": ""
      },
      {
        "name": "感受生命",
        "desc": "感受到自身為方圓的全部生命體的生命能力强弱",
        "quick": "",
        "expert": ""
      }
    ]
  }
];

const ALIAS: Record<string, string> = {
  雷: "電",
  閃電: "電",
  機: "機械",
  機器: "機械",
  幻術: "幻",
  幻想: "幻",
};

export function findElement(raw: string | null | undefined): ElementSchool | undefined {
  const text = String(raw ?? "").trim().replace(/系$/, "");
  if (!text) return undefined;
  const pools = [activeElements(), ELEMENTS];
  for (const pool of pools) {
    const direct = pool.find((row) => row.name === text || row.icon === text);
    if (direct) return direct;
  }
  const alias = ALIAS[text];
  if (!alias) return undefined;
  for (const pool of pools) {
    const hit = pool.find((row) => row.name === alias);
    if (hit) return hit;
  }
  return undefined;
}

function originalElement(raw: string | null | undefined): ElementSchool | undefined {
  const text = String(raw ?? "").trim().replace(/系$/, "");
  if (!text) return undefined;
  const direct = ELEMENTS.find((row) => row.name === text || row.icon === text);
  if (direct) return direct;
  const alias = ALIAS[text];
  if (!alias) return undefined;
  return ELEMENTS.find((row) => row.name === alias);
}

function toSpell(row: ElementSkill): Spell {
  return {
    name: row.name,
    desc: row.desc,
    quick: false,
    quickEffect: row.quick,
    expert: false,
    expertEffect: row.expert,
  };
}

/** Swap the element and the skills, icon, and temperament the sheet derives from it. */
export function applyElement(character: Character, rawName: string): Character {
  const school = findElement(rawName);
  if (!school) {
    return { ...character, elementName: rawName.trim() };
  }
  const head = character.traits.slice(0, 2);
  const tail = character.traits.slice(4);
  return {
    ...character,
    elementName: school.name,
    elementIcon: school.icon,
    personality: [school.positive, school.negative].filter(Boolean),
    traits: [...head, school.negative, school.positive, ...tail],
    cantrips: school.cantrips.map((row) => ({ name: row.name, desc: row.desc })),
    spells: school.spells.map(toSpell),
  };
}

/** True when the card's spells are exactly this element's 技能表 rows.
 * Those cells are formulas on the sheet, so a push must not overwrite them.
 */
export function sheetOwnsElementSkills(character: Character): boolean {
  const school = originalElement(character.elementName);
  if (!school) return false;
  if (character.cantrips.length !== school.cantrips.length) return false;
  if (character.spells.length !== school.spells.length) return false;
  for (let i = 0; i < school.cantrips.length; i += 1) {
    const row = character.cantrips[i];
    const src = school.cantrips[i]!;
    if (!row || row.name !== src.name || row.desc !== src.desc) return false;
  }
  for (let i = 0; i < school.spells.length; i += 1) {
    const row = character.spells[i];
    const src = school.spells[i]!;
    if (!row || row.name !== src.name || row.desc !== src.desc) return false;
    if ((row.quickEffect || "") !== src.quick) return false;
    if ((row.expertEffect || "") !== src.expert) return false;
  }
  return true;
}

export function sheetOwnsElementTraits(character: Character): boolean {
  const school = originalElement(character.elementName);
  if (!school) return false;
  return character.traits[2] === school.negative && character.traits[3] === school.positive;
}

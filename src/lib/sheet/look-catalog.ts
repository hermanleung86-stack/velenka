export type LookSeed = {
  kind: "表情" | "髮型" | "帽子" | "衣服" | "外套" | "動作" | "鞋子" | "飾物" | "套裝";
  name: string;
  gender: "男" | "女" | "通用";
  unlock: string;
  note?: string;
  src?: string;
};

const piece = (kind: LookSeed["kind"], name: string, gender: LookSeed["gender"] = "通用"): LookSeed => ({
	kind,
	name,
	gender,
	unlock: ""
});
/** 十套男裝、十套女裝，以及它們用到的衣服、髮型、外套、鞋、帽、飾物、表情、動作。 */
export const EXTRA_LOOKS: LookSeed[] = [
	piece("表情", "皺眉"),
	piece("表情", "專注"),
	piece("表情", "疲憊"),
	piece("表情", "平靜"),
	piece("表情", "開心"),
	piece("表情", "嚴肅"),
	piece("表情", "認真"),
	piece("表情", "警覺"),
	piece("表情", "好奇"),
	piece("表情", "高傲"),
	piece("表情", "痛苦"),
	piece("表情", "慌張"),
	piece("表情", "得意"),
	piece("動作", "蹲下"),
	piece("動作", "鞠躬"),
	piece("動作", "施法"),
	piece("動作", "扛物"),
	piece("動作", "招手"),
	piece("動作", "立正"),
	piece("髮型", "淺棕束髮"),
	piece("髮型", "淺棕後梳"),
	piece("髮型", "淺棕亂短髮"),
	piece("髮型", "淺棕中分"),
	piece("髮型", "淺棕微捲"),
	piece("髮型", "淺棕平頭"),
	piece("髮型", "淺棕亂髮"),
	piece("髮型", "淺棕波浪短髮"),
	piece("帽子", "黑色窄簷帽"),
	piece("帽子", "卡其布帽"),
	piece("帽子", "深藍大蓋帽"),
	piece("帽子", "棕色皮帽"),
	piece("帽子", "棕色報童帽"),
	piece("帽子", "白色船形帽"),
	piece("帽子", "紅色頭巾", "女"),
	piece("帽子", "黑色貝雷帽"),
	piece("帽子", "黑色小禮帽", "女"),
	piece("鞋子", "牛津鞋", "男"),
	piece("鞋子", "工作靴"),
	piece("鞋子", "軍靴"),
	piece("鞋子", "登山靴"),
	piece("鞋子", "漆皮鞋", "男"),
	piece("鞋子", "布鞋"),
	piece("鞋子", "舊皮靴"),
	piece("鞋子", "繡花鞋", "女"),
	piece("鞋子", "高跟鞋", "女"),
	piece("鞋子", "短靴", "女"),
	piece("鞋子", "軟鞋"),
	piece("鞋子", "細跟鞋", "女"),
	piece("飾物", "銀懷錶", "男"),
	piece("飾物", "金色校徽"),
	piece("飾物", "棕色粗手套"),
	piece("飾物", "銀色哨子"),
	piece("飾物", "棕色箭袋"),
	piece("飾物", "黑領結", "男"),
	piece("飾物", "卡其布袋"),
	piece("飾物", "綠色護符"),
	piece("飾物", "銀色口琴"),
	piece("飾物", "銀色識別牌"),
	piece("飾物", "玉鐲", "女"),
	piece("飾物", "銅鈴"),
	piece("飾物", "米色骨飾"),
	piece("飾物", "珍珠鍊", "女"),
	piece("飾物", "卡其布包"),
	piece("飾物", "白色水晶"),
	piece("飾物", "黑色相機"),
	piece("飾物", "珍珠", "女"),
	piece("外套", "黑呢大衣", "男"),
	piece("外套", "學院外套"),
	piece("外套", "工裝背心", "男"),
	piece("外套", "防雨外套"),
	piece("外套", "皮毛斗篷"),
	piece("外套", "破外套"),
	piece("外套", "長袍罩"),
	piece("外套", "短外套"),
	piece("外套", "軍大衣", "男"),
	piece("外套", "短披肩", "女"),
	piece("外套", "圍裙", "女"),
	piece("外套", "皮毛披肩"),
	piece("外套", "裘披肩", "女"),
	piece("外套", "舊大衣"),
	piece("外套", "星紋斗篷"),
	piece("外套", "風衣"),
	piece("外套", "毛皮短衣", "女"),
	piece("衣服", "深灰西裝", "男"),
	piece("衣服", "卡其粗布衫", "男"),
	piece("衣服", "深藍制服", "男"),
	piece("衣服", "棕色獵裝", "男"),
	piece("衣服", "黑色燕尾服", "男"),
	piece("衣服", "灰色補丁衫", "男"),
	piece("衣服", "深色長袍", "男"),
	piece("衣服", "藍色條紋衫", "男"),
	piece("衣服", "卡其衫", "男"),
	piece("衣服", "墨色旗袍", "女"),
	piece("衣服", "粉色碎花衫", "女"),
	piece("衣服", "女深藍制服", "女"),
	piece("衣服", "棕色女棕色獵裝", "女"),
	piece("衣服", "黑色長禮服", "女"),
	piece("衣服", "灰色補丁裙", "女"),
	piece("衣服", "紫色星紋長袍", "女"),
	piece("衣服", "白色襯衫裙", "女"),
	piece("衣服", "紅色洋裝", "女"),
	{
		kind: "套裝",
		name: "男夜巡",
		gender: "男",
		unlock: "",
		note: "髮棕色側分短髮／套黑呢大衣／衣深灰西裝／鞋牛津鞋／帽黑色窄簷帽／飾銀懷錶／情冷臉／動站立"
	},
	{
		kind: "套裝",
		name: "男學院",
		gender: "男",
		unlock: "",
		note: "髮黑色齊耳短髮／套學院外套／衣深藍男校服／鞋皮鞋／帽無／飾金色校徽／情微笑／動行走"
	},
	{
		kind: "套裝",
		name: "男碼頭",
		gender: "男",
		unlock: "",
		note: "髮黑色寸頭／套工裝背心／衣卡其粗布衫／鞋工作靴／帽卡其布帽／飾棕色粗手套／情皺眉／動扛物"
	},
	{
		kind: "套裝",
		name: "男執法",
		gender: "男",
		unlock: "",
		note: "髮棕色側分短髮／套防雨外套／衣深藍制服／鞋軍靴／帽深藍大蓋帽／飾銀色哨子／情冷臉／動持械"
	},
	{
		kind: "套裝",
		name: "男山獵",
		gender: "男",
		unlock: "",
		note: "髮淺棕束髮／套皮毛斗篷／衣棕色獵裝／鞋登山靴／帽棕色皮帽／飾棕色箭袋／情專注／動蹲下"
	},
	{
		kind: "套裝",
		name: "男宴會",
		gender: "男",
		unlock: "",
		note: "髮淺棕後梳／套無／衣黑色燕尾服／鞋漆皮鞋／帽無／飾黑領結／情微笑／動鞠躬"
	},
	{
		kind: "套裝",
		name: "男巷尾",
		gender: "男",
		unlock: "",
		note: "髮淺棕亂短髮／套破外套／衣灰色補丁衫／鞋布鞋／帽無／飾卡其布袋／情疲憊／動行走"
	},
	{
		kind: "套裝",
		name: "男術士",
		gender: "男",
		unlock: "",
		note: "髮淺棕中分／套長袍罩／衣深色長袍／鞋布鞋／帽深灰兜帽／飾綠色護符／情平靜／動施法"
	},
	{
		kind: "套裝",
		name: "男樂手",
		gender: "男",
		unlock: "",
		note: "髮淺棕微捲／套短外套／衣藍色條紋衫／鞋舊皮靴／帽棕色報童帽／飾銀色口琴／情開心／動揮手"
	},
	{
		kind: "套裝",
		name: "男軍戶",
		gender: "男",
		unlock: "",
		note: "髮淺棕平頭／套軍大衣／衣卡其衫／鞋軍靴／帽白色船形帽／飾銀色識別牌／情嚴肅／動立正"
	},
	{
		kind: "套裝",
		name: "女香戶",
		gender: "女",
		unlock: "",
		note: "髮淺棕低髻／套短披肩／衣墨色旗袍／鞋繡花鞋／帽無／飾玉鐲／情微笑／動站立"
	},
	{
		kind: "套裝",
		name: "女學院",
		gender: "女",
		unlock: "",
		note: "髮淺棕高馬尾／套學院外套／衣深藍女校服／鞋皮鞋／帽無／飾金色校徽／情認真／動行走"
	},
	{
		kind: "套裝",
		name: "女夜市",
		gender: "女",
		unlock: "",
		note: "髮淺棕低馬尾／套圍裙／衣粉色碎花衫／鞋布鞋／帽紅色頭巾／飾銅鈴／情開心／動招手"
	},
	{
		kind: "套裝",
		name: "女執法",
		gender: "女",
		unlock: "",
		note: "髮黑色齊耳短髮／套防雨外套／衣女深藍制服／鞋軍靴／帽深藍大蓋帽／飾銀色哨子／情冷臉／動持械"
	},
	{
		kind: "套裝",
		name: "女山獵",
		gender: "女",
		unlock: "",
		note: "髮淺棕雙麻花／套皮毛披肩／衣棕色女棕色獵裝／鞋登山靴／帽棕色皮帽／飾米色骨飾／情警覺／動蹲下"
	},
	{
		kind: "套裝",
		name: "女宴會",
		gender: "女",
		unlock: "",
		note: "髮白色高髻／套裘披肩／衣黑色長禮服／鞋高跟鞋／帽無／飾珍珠鍊／情微笑／動鞠躬"
	},
	{
		kind: "套裝",
		name: "女巷尾",
		gender: "女",
		unlock: "",
		note: "髮淺棕亂髮／套舊大衣／衣灰色補丁裙／鞋布鞋／帽無／飾卡其布包／情疲憊／動行走"
	},
	{
		kind: "套裝",
		name: "女術士",
		gender: "女",
		unlock: "",
		note: "髮黑色直長髮／套星紋斗篷／衣紫色星紋長袍／鞋軟鞋／帽深灰兜帽／飾白色水晶／情平靜／動施法"
	},
	{
		kind: "套裝",
		name: "女記者",
		gender: "女",
		unlock: "",
		note: "髮淺棕波浪短髮／套風衣／衣白色襯衫裙／鞋短靴／帽黑色貝雷帽／飾黑色相機／情好奇／動行走"
	},
	{
		kind: "套裝",
		name: "女貴族",
		gender: "女",
		unlock: "",
		note: "髮白色高髻／套毛皮短衣／衣紅色洋裝／鞋細跟鞋／帽黑色小禮帽／飾珍珠／情高傲／動站立"
	}
];
export function parseOutfit(note: string) {
	const grab = (key: string) => {
		const value = note.match(new RegExp(`${key}([^／]+)`))?.[1]?.trim() ?? "";
		return value === "無" ? "" : value;
	};
	return {
		hair: grab("髮"),
		coat: grab("套"),
		clothes: grab("衣"),
		shoes: grab("鞋"),
		hat: grab("帽"),
		accessory: grab("飾"),
		expression: grab("情"),
		pose: grab("動")
	};
}

export function gachaLook(kind: string, name: string) {
  if (kind !== "套裝" && kind !== "衣服" && kind !== "外套") return false;
  return EXTRA_LOOKS.some((row) => row.kind === kind && row.name === name);
}

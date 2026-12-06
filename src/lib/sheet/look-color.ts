export const COLOR_HEX: Record<string, string> = {
  黑色: "#2a221c",
  白色: "#f3efe6",
  紅色: "#9a3030",
  赤色: "#9a3030",
  棕色: "#6b4428",
  淺棕: "#c4a574",
  深棕: "#4a3024",
  藍色: "#3d5f8a",
  深藍: "#243654",
  綠色: "#3d6b4f",
  金色: "#c2a15a",
  灰色: "#8a847c",
  深灰: "#4e4a46",
  淺灰: "#c8c2b8",
  橙色: "#c46a2e",
  紫色: "#5c3d6e",
  粉色: "#d4899a",
  米色: "#e2d0b4",
  卡其: "#b7a06a",
  藏青: "#243654",
  墨色: "#241c24",
  銀色: "#c5c8ce",
  銅色: "#a86b3c",
  黃色: "#e2c15a",
  深色: "#2a221c",
  珍珠: "#f4efe8",
  玉: "#7d9a78",
};

const COLOR_WORDS = Object.keys(COLOR_HEX).sort((a, b) => b.length - a.length);

export const LOOK_RENAMES: Record<string, string> = {
  男校服: "深藍男校服",
  女校服: "深藍女校服",
  紳士服: "黑色紳士服",
  淑女服: "米色淑女服",
  便服: "卡其便服",
  運動服: "灰色運動服",
  睡衣: "白色睡衣",
  大衣: "深灰大衣",
  粗布衫: "卡其粗布衫",
  獵裝: "棕色獵裝",
  燕尾服: "黑色燕尾服",
  補丁衫: "灰色補丁衫",
  條紋衫: "藍色條紋衫",
  碎花衫: "粉色碎花衫",
  女獵裝: "棕色女獵裝",
  長禮服: "黑色長禮服",
  補丁裙: "灰色補丁裙",
  星紋長袍: "紫色星紋長袍",
  襯衫裙: "白色襯衫裙",
  洋裝: "紅色洋裝",
  齊耳短髮: "黑色齊耳短髮",
  層次短髮: "深棕層次短髮",
  側分短髮: "棕色側分短髮",
  寸頭: "黑色寸頭",
  精靈短髮: "金色精靈短髮",
  直長髮: "黑色直長髮",
  大波浪: "棕色大波浪",
  齊腰長髮: "深棕齊腰長髮",
  低髻: "淺棕低髻",
  高髻: "白色高髻",
  高馬尾: "淺棕高馬尾",
  低馬尾: "淺棕低馬尾",
  側編: "淺棕側編",
  雙麻花: "淺棕雙麻花",
  束髮: "淺棕束髮",
  後梳: "淺棕後梳",
  亂短髮: "淺棕亂短髮",
  中分: "淺棕中分",
  微捲: "淺棕微捲",
  平頭: "淺棕平頭",
  亂髮: "淺棕亂髮",
  波浪短髮: "淺棕波浪短髮",
  棒球帽: "深藍棒球帽",
  禮帽: "黑色禮帽",
  毛線帽: "紅色毛線帽",
  兜帽: "深灰兜帽",
  窄簷帽: "黑色窄簷帽",
  布帽: "卡其布帽",
  大蓋帽: "深藍大蓋帽",
  皮帽: "棕色皮帽",
  報童帽: "棕色報童帽",
  船形帽: "白色船形帽",
  頭巾: "紅色頭巾",
  貝雷帽: "黑色貝雷帽",
  小禮帽: "黑色小禮帽",
  眼鏡: "黑色眼鏡",
  耳環: "金色耳環",
  項鍊: "金色項鍊",
  圍巾: "紅色圍巾",
  校徽: "金色校徽",
  粗手套: "棕色粗手套",
  哨子: "銀色哨子",
  箭袋: "棕色箭袋",
  布袋: "卡其布袋",
  護符: "綠色護符",
  口琴: "銀色口琴",
  識別牌: "銀色識別牌",
  骨飾: "米色骨飾",
  布包: "卡其布包",
  水晶: "白色水晶",
  相機: "黑色相機",
};

export function stripLookColor(name: string) {
  let text = name.trim();
  for (const word of COLOR_WORDS) {
    if (text.startsWith(word) && text.length > word.length) {
      text = text.slice(word.length);
      break;
    }
  }
  return text;
}

export function hexOfLook(name: string) {
  for (const word of COLOR_WORDS) {
    if (name.startsWith(word)) return COLOR_HEX[word] ?? "#2a221c";
  }
  const renamed = LOOK_RENAMES[name.trim()];
  if (renamed) return hexOfLook(renamed);
  return "#2a221c";
}

export function sampleItemColor(src: string) {
  return new Promise<string>((resolve) => {
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = 48;
      const h = 48;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        resolve("");
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      let raw: Uint8ClampedArray;
      try {
        raw = ctx.getImageData(0, 0, w, h).data;
      } catch {
        resolve("");
        return;
      }
      const at = (x: number, y: number) => {
        const i = (y * w + x) * 4;
        return [raw[i] ?? 0, raw[i + 1] ?? 0, raw[i + 2] ?? 0];
      };
      const bg = at(1, 1);
      const far = (p: number[]) => Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 42;
      const rows: number[][] = [];
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const p = at(x, y);
          if (p[0] > 242 && p[1] > 242 && p[2] > 242) continue;
          if (far(p)) rows.push(p);
        }
      }
      if (rows.length < 12) {
        resolve("");
        return;
      }
      const pick = (index: number) => {
        const values = rows.map((row) => row[index] ?? 0).sort((a, b) => a - b);
        return values[Math.floor(values.length / 2)] ?? 0;
      };
      const hex = [0, 1, 2]
        .map((index) => Math.max(0, Math.min(255, pick(index))).toString(16).padStart(2, "0"))
        .join("");
      resolve(`#${hex}`);
    };
    img.onerror = () => resolve("");
    img.src = src;
  });
}

import sharp from "sharp";
import { z } from "zod";
import { getSql } from "../db.ts";
import { saveCharacterPortraitFile } from "./enemy-image.ts";
import { ensureHubLoaded, findHubCharacter, persistImportedHub, writeHubCharacter } from "./hub.ts";
import { saveCutoutToDb } from "./portrait-db.ts";
import { characterCutoutPath } from "./portrait-url.ts";
import { physiqueShape } from "./physique.ts";

export const CREATION_BODY_LIMIT = 2;
export const CREATION_ZOOM_LIMIT = 1;

const Facts = z.object({
  gender: z.string().max(20).optional(),
  origin: z.string().max(40).optional(),
  series: z.string().max(40).optional(),
  height: z.string().max(20).optional(),
  physique: z.string().max(40).optional(),
  bio: z.string().max(800).optional(),
  look: z.string().max(400).optional(),
  age: z.string().max(20).optional(),
  kind: z.string().max(20).optional(),
  school: z.string().max(20).optional(),
  profession: z.string().max(40).optional(),
  skinTone: z.enum(["白皙", "自然", "麥色", "古銅", "深棕", "深色"]).optional(),
  faceType: z.enum(["亞洲人", "外國人"]).optional(),
  hairColor: z.enum(["黑色", "深啡", "淺啡", "金色", "紅色", "銀灰", "白色", "藍色", "綠色", "粉紅", "紫色"]).optional(),
  eyeColor: z.enum(["黑色", "深啡", "淺啡", "灰色", "藍色", "綠色", "琥珀色", "紅色", "紫色", "金色"]).optional(),
});

// Appearance choices are whitelisted: only the exact option labels below are
// mapped into the prompt. Any other value (including free text from an old or
// modified client) is ignored, never interpolated into the prompt.
type FactsInput = Omit<z.infer<typeof Facts>, "skinTone" | "faceType" | "hairColor" | "eyeColor"> & {
  skinTone?: string;
  faceType?: string;
  hairColor?: string;
  eyeColor?: string;
};

const SKIN_TONE_EN: Record<string, string> = {
  白皙: "fair pale",
  自然: "natural light-medium",
  麥色: "warm wheat-toned tan",
  古銅: "bronzed tan",
  深棕: "deep brown",
  深色: "very dark brown",
};

const FACE_TYPE_EN: Record<string, string> = {
  亞洲人:
    "Face structure must be exactly East Asian: East Asian facial bone structure with natural adult facial proportions, a naturally softer brow ridge, and a natural East Asian nose bridge and cheekbone contour, rendered as a real adult person, never a caricature or stereotype. Keep the same rendering, lighting, head-to-body proportions and adult realism as the other characters so this person belongs in the same cast.",
  外國人:
    "Face structure must be exactly non-East-Asian foreign: a non-East-Asian foreign facial bone structure with deeper-set eye sockets, a more pronounced brow ridge, a higher straight nose bridge, and cheekbones, jawline and lip shape clearly distinct from an East Asian face. This must NOT be an East Asian face with different colouring. Keep the eyes slightly smaller, about 0.85-1.0 times the usual eye size for this style, never large doll-like eyes. This eye-size requirement takes priority over any generic expressive-eyes wording elsewhere in this prompt. Keep the same rendering, lighting, head-to-body proportions and adult realism as the other characters so this person belongs in the same cast.",
};

const HAIR_COLOR_EN: Record<string, string> = {
  黑色: "black",
  深啡: "dark brown",
  淺啡: "light brown",
  金色: "golden blonde",
  紅色: "red",
  銀灰: "silver-grey",
  白色: "white",
  藍色: "blue",
  綠色: "green",
  粉紅: "pink",
  紫色: "purple",
};

const EYE_COLOR_EN: Record<string, string> = {
  黑色: "black",
  深啡: "dark brown",
  淺啡: "light brown",
  灰色: "grey",
  藍色: "blue",
  綠色: "green",
  琥珀色: "amber",
  紅色: "red",
  紫色: "purple",
  金色: "golden",
};

function appearanceLine(data: { skinTone?: string; faceType?: string; hairColor?: string; eyeColor?: string }) {
  // Object.hasOwn guard: plain-object indexing would hit the prototype chain
  // for keys like "__proto__", "constructor" or "toString" and leak garbage
  // into the prompt. Only own whitelist keys may map.
  const pick = (map: Record<string, string>, key: string | undefined) =>
    key && Object.hasOwn(map, key) ? map[key] : undefined;
  const skin = pick(SKIN_TONE_EN, data.skinTone);
  const face = pick(FACE_TYPE_EN, data.faceType);
  const hair = pick(HAIR_COLOR_EN, data.hairColor);
  const eye = pick(EYE_COLOR_EN, data.eyeColor);
  return [
    skin ? `Skin tone must be exactly ${skin} on the face, neck, hands and all visible skin.` : "",
    face ?? "",
    hair ? `Hair colour must be exactly ${hair}, covering all visible hair.` : "",
    eye ? `Eye colour must be exactly ${eye} in both irises.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

async function counts(userId: string) {
  const sql = await getSql();
  await sql.query(
    `create table if not exists game_rules (
      key text primary key,
      value text not null
    )`,
  );
  const key = `createGen:${userId}`;
  const rows = await sql.query<{ value: string }>(`select value from game_rules where key = $1`, [key]);
  let body = 0;
  let zoom = 0;
  try {
    const parsed = JSON.parse(rows[0]?.value || "{}") as { body?: number; zoom?: number };
    body = Math.max(0, Math.round(Number(parsed.body) || 0));
    zoom = Math.max(0, Math.round(Number(parsed.zoom) || 0));
  } catch {
    body = 0;
    zoom = 0;
  }
  return {
    key,
    body,
    zoom,
    bodyLeft: Math.max(0, CREATION_BODY_LIMIT - body),
    zoomLeft: Math.max(0, CREATION_ZOOM_LIMIT - zoom),
  };
}

async function saveCounts(key: string, body: number, zoom: number) {
  const sql = await getSql();
  await sql.query(
    `insert into game_rules (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, JSON.stringify({ body, zoom })],
  );
}

function keyOrThrow() {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) throw new Error("這部伺服器還沒有生圖金鑰");
  return key;
}

function imageError(detail: string) {
  if (/spending-limit|run out of credits|personal-team-blocked/i.test(detail)) {
    return "生圖額度用完了。請到 grok.com 用量頁加點數，或換一把還有額度的金鑰。";
  }
  return detail.slice(0, 180) || "生成失敗";
}

async function oneImage(body: Record<string, unknown>, endpoint: "generations" | "edits") {
  const res = await fetch(`https://api.x.ai/v1/images/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${keyOrThrow()}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(140_000),
  });
  if (!res.ok) throw new Error(imageError(await res.text().catch(() => "")));
  const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const item = json.data?.[0];
  if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
  if (item?.url) {
    const fetched = await fetch(item.url, { signal: AbortSignal.timeout(30_000) });
    if (!fetched.ok) throw new Error("生成結果讀不到");
    const mime = fetched.headers.get("content-type")?.split(";")[0] || "image/png";
    const bytes = new Uint8Array(await fetched.arrayBuffer());
    return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
  }
  throw new Error("生成沒有回圖");
}

function factLine(data: FactsInput) {
  // Do not repeat appearanceLine here: standPrompt already carries the full
  // appearance specification once, and makeCreationPair sends
  // standPrompt + factLine, so repeating it would duplicate the spec.
  const appearance = appearanceLine(data);
  return [
    data.gender ? `Gender: ${data.gender}` : "",
    data.origin ? `Social stratum: ${data.origin}` : "",
    data.series ? `Series: ${data.series}` : "",
    data.height ? `Height: ${data.height}` : "",
    data.physique ? `Build: ${data.physique}` : "",
    data.bio ? `Background: ${data.bio}` : "",
    data.look
      ? `Appearance written by the player: ${data.look}`
      : appearance
        ? "The player chose the appearance specified in this prompt. Follow it exactly; infer only details the player did not specify, such as hairstyle and clothes."
        : "The player did not describe the appearance. Infer a clear face, hair, and clothes from the stratum and background.",
  ]
    .filter(Boolean)
    .join(". ");
}

const STYLE =
  "Polished Japanese semi-realistic anime RPG character art. Distinct jaw, expressive eyes, a subtly shaded nose, matte skin, and sculpted hair masses with a few fine strands. Soft directional light, clear facial shadows, broad folds in cotton, narrow highlights on leather, small glints on metal. Not a photo, not chibi, not a sticker. Avoid low angles, elongated fashion anatomy, oversized heads, tiny heads, plastic skin, heavy outlines, flat cel shading, and coarse oil texture. One person only. No text, no watermark, no extra limbs.";

const CLOTHES: Record<string, string> = {
  貴族: "formal dark noble clothes in fine cloth: a tailored long coat or a long dress, with good shoes",
  富人: "expensive tailored city clothes: a fine coat, a clean shirt, and good shoes, not a uniform",
  菁英: "neat scholarly city clothes: a clean dark coat over simple clothes, not flashy",
  香戶: "merchant clothes: a practical vest or short coat in good cloth, complete and tidy",
  平民: "plain everyday citizen clothes: a simple shirt with trousers, or a simple dress, nothing expensive",
  山民: "sturdy mountain clothes: layered rough cloth, a short coat, and boots",
  軍戶: "plain military-household clothes: a simple uniform jacket and trousers, no armor, no parade",
  法戶: "sober court clothes: a dark long coat, formal and quiet",
  官戶: "neat official clothes: a dark formal coat, tidy, not a costume",
  富戶: "wealthy household clothes: fine cloth and a good coat, not a uniform",
  貧民: "worn simple clothes: patched but complete, a shirt and trousers or a plain dress",
};

const SCHOOL_EN: Record<string, string> = {
  土: "earth",
  火: "fire",
  水: "water",
  風: "wind",
  冰: "ice",
  電: "lightning",
  植物: "plant",
  機械: "machine",
  重力: "gravity",
  光: "light",
  暗: "dark",
  毒: "poison",
  召喚: "summoning",
  想像: "imagination",
  幻: "illusion",
  聲: "sound",
  變化: "transformation",
  記憶: "memory",
  預言: "prophecy",
};

function clothesFor(origin: string | undefined, gender: string | undefined) {
  const cut = (origin && Object.hasOwn(CLOTHES, origin) ? CLOTHES[origin] : undefined) || "plain everyday clothes that match the social stratum, complete and tidy";
  const who = gender === "女" ? "The outfit may be a coat and skirt or a long dress." : "The outfit is a coat or jacket with trousers.";
  return `${cut}. ${who} Normal standing clothes only. Deep green, ink blue, and brown dominate. Metal and red are only small accents.`;
}

function headSpec(height: string | undefined) {
  const n = Number(String(height ?? "").replace(/[^\d.]/g, ""));
  const cm = n >= 145 && n <= 185 ? n : 165;
  const heads = (6.65 + ((cm - 145) / 40) * 0.7).toFixed(2);
  return { cm, heads };
}

function buildLine(data: FactsInput) {
  const { cm, heads } = headSpec(data.height);
  const who = data.gender === "女" ? "adult woman" : data.gender === "男" ? "adult man" : "adult";
  const age = data.age?.replace(/[^\d]/g, "");
  return `${age ? `${age}-year-old ` : ""}${who}, ${cm} cm, ${physiqueShape(data.physique)}, about ${heads} heads tall`;
}

function occupationFor(data: FactsInput) {
  const role =
    data.series === "術士學院"
      ? "academy student"
      : data.series === "靈探"
        ? "spirit investigator"
        : data.series === "執法專員"
          ? "city law enforcer"
          : data.series === "邊防軍"
            ? "border officer"
            : "";
  const school = data.kind === "術士" && data.school ? `${(Object.hasOwn(SCHOOL_EN, data.school) ? SCHOOL_EN[data.school] : undefined) || data.school} mage` : data.kind === "術士" ? "mage" : "";
  const job =
    data.profession === "律師"
      ? "lawyer"
      : data.profession === "外科醫生"
        ? "surgeon"
        : data.profession === "心理學家"
          ? "psychologist"
          : data.profession === "私家偵探"
            ? "private investigator"
            : data.profession === "職業保鏢"
              ? "bodyguard"
              : "";
  return [role, data.origin ? `${data.origin} household` : "", school, job].filter(Boolean).join(", ") || "city citizen";
}

function gestureFor(data: FactsInput) {
  if (data.profession === "外科醫生") return "One hand holds a small leather medical bag by the handle. The other hand is relaxed. The face is calm and attentive.";
  if (data.profession === "律師") return "One hand holds a thin folded document at the side. The other hand is relaxed. The mouth is level and serious.";
  if (data.profession === "私家偵探") return "One hand rests in a pocket. The other holds a small notebook down by the hip. The expression is unhurried.";
  if (data.profession === "職業保鏢") return "Both hands are visible and relaxed, one slightly forward, not a fighting pose. The stance is solid.";
  if (data.profession === "心理學家") return "One hand is loosely open at the side. The other rests near the coat. The face is quiet and attentive.";
  if (data.series === "術士學院" && data.school === "土") {
    return "One shoulder lifts slightly under a worn leather satchel. The other hand is loosely open, and a few small stones hover just above the fingertips.";
  }
  if (data.series === "術士學院") return "One shoulder lifts slightly under a worn leather satchel. The other hand hangs relaxed and empty. No magic effect and no floating objects.";
  if (data.series === "靈探") return "One hand rests in a pocket. The other holds a small camera down by the hip. The expression is composed. If the hair is long, it falls over one shoulder.";
  if (data.series === "執法專員") return "The brows are slightly tight and the mouth is level. One hand holds a short folded citation at the side, not a long strip. The other hand is relaxed.";
  if (data.series === "邊防軍") return "A long dark coat and tall boots. One hand holds a cap against the hip. The other hand rests naturally. Ignore the boot heel when judging leg length.";
  return "A natural standing stance. One hand is slightly occupied with a small everyday object. The other hand is relaxed. Both hands stay readable at phone size.";
}

function standPrompt(data: FactsInput) {
  const { heads } = headSpec(data.height);
  return [
    `Draw ${buildLine(data)}. Occupation: ${occupationFor(data)}. Clothing: ${clothesFor(data.origin, data.gender)} Gesture and prop: ${gestureFor(data)}`,
    appearanceLine(data),
    "Draw this one person in a polished Japanese semi-realistic anime RPG style.",
    "Give the character a distinct jaw, expressive eyes, a subtly shaded nose, matte skin, and sculpted hair masses with a few fine strands.",
    "Use soft directional light, clear facial shadows, broad folds in cotton, narrow highlights on leather, and small glints on metal.",
    `Keep the full figure visible at eye level, about ${heads} heads tall. Adult characters stay between 6.65 and 7.35 heads. Use a natural stance, believable hands, and a silhouette that reads at phone size.`,
    "Measure one head from the crown to the chin. Ignore hair volume, hats, and heel height. On a smaller body, keep an adult jaw and adult hand size. Do not shoot from below. Do not lengthen the legs. Do not shrink the head. Do not enlarge the head or narrow the shoulders.",
    "FULL BODY from head to toe. This is not a portrait, not a bust, and not a waist-up crop. Show the head, torso, both arms, both hands, both legs, and both feet. The head is near the top edge. Both feet are near the bottom edge. The character stands still and faces the viewer.",
    "Background is one flat solid magenta #FF00FF. Every background pixel is that same colour. No buildings, no street, no sky, no ground, no shadow, no parchment, no city skyline, no frame, no second person.",
    "Avoid low angles, elongated fashion anatomy, oversized heads, plastic skin, heavy outlines, flat cel shading, and coarse oil texture.",
  ]
    .filter(Boolean)
    .join(" ");
}

const EXPAND =
  "Redraw this exact person as one full-body standing picture in the same polished Japanese semi-realistic anime style. This must not be a portrait, bust, or waist-up crop. Show the whole body: head, torso, both arms, both hands, both legs, and both feet. Head near the top edge. Both feet near the bottom edge. Eye-level view, about seven heads tall, adult jaw, believable hands. Keep the same face, hair, skin, scars, and clothes. Background is one flat solid magenta #FF00FF. No scenery, no floor, no sky, no parchment.";

const CLEAN_BG =
  "Keep this exact full-body person, pose, clothes, face, hair, and polished Japanese semi-realistic rendering. Both feet stay visible. Replace the entire background with one flat solid magenta #FF00FF. Remove buildings, sky, street, ground, parchment, city skyline, and shadows. Do not crop the body. Do not turn this into a portrait. Do not change the head size.";

async function knockAndZoom(dataUrl: string) {
  const decoded = decodeImage(dataUrl);
  const fitted = await fitStandee(Buffer.from(decoded.bytes));
  return { body: new Uint8Array(fitted.full), zoom: new Uint8Array(fitted.closeup) };
}

function isMagentaPixel(r: number, g: number, b: number) {
  return r > 80 && b > 80 && g + 40 < r && g + 40 < b && Math.abs(r - b) < 90;
}

function knockPixels(data: Buffer, w: number, h: number) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    if (isMagentaPixel(r, g, b)) data[i + 3] = 0;
  }
}

function opaqueBoxOf(data: Buffer, w: number, h: number) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((data[(y * w + x) * 4 + 3] ?? 0) < 16) continue;
      count += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!count || maxX < minX || maxY < minY) return null;
  return { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

async function borderIsScreen(input: Buffer) {
  const w = 40;
  const h = 60;
  const tiny = await sharp(input).rotate().resize(w, h, { fit: "fill" }).removeAlpha().raw().toBuffer();
  let hit = 0;
  let total = 0;
  const sample = (x: number, y: number) => {
    const i = (y * w + x) * 3;
    total += 1;
    if (isMagentaPixel(tiny[i] ?? 0, tiny[i + 1] ?? 0, tiny[i + 2] ?? 0)) hit += 1;
  };
  for (let x = 0; x < w; x++) {
    sample(x, 0);
    sample(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    sample(0, y);
    sample(w - 1, y);
  }
  return total > 0 && hit / total > 0.65;
}

async function figureIsBust(input: Buffer) {
  const meta = await sharp(input).rotate().metadata();
  if ((meta.height || 1) / (meta.width || 1) < 1.35) return true;
  const sized = await sharp(input)
    .rotate()
    .resize({ width: 180, height: 320, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const data = Buffer.from(sized.data);
  const w = sized.info.width;
  const h = sized.info.height;
  knockPixels(data, w, h);
  const box = opaqueBoxOf(data, w, h);
  if (!box) return true;
  return box.height / Math.max(1, box.width) < 1.7;
}

async function editLook(sourceUrl: string, prompt: string) {
  return oneImage(
    {
      model: "grok-imagine-image-2.0",
      prompt,
      image: { url: sourceUrl, type: "image_url" },
      resolution: "1k",
      quality: "low",
      response_format: "b64_json",
    },
    "edits",
  );
}

async function ensureFullBody(dataUrl: string) {
  const buf = Buffer.from(decodeImage(dataUrl).bytes);
  const bust = await figureIsBust(buf);
  const screen = await borderIsScreen(buf);
  if (!bust && screen) return dataUrl;
  return editLook(dataUrl, bust ? EXPAND : CLEAN_BG);
}

async function fitStandee(input: Buffer) {
  const sized = await sharp(input)
    .rotate()
    .resize({ width: 900, height: 1600, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const data = Buffer.from(sized.data);
  const w = sized.info.width;
  const h = sized.info.height;
  knockPixels(data, w, h);
  const box = opaqueBoxOf(data, w, h);
  if (!box || box.height < 8) throw new Error("去背後沒有角色");
  const knocked = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  const canvasW = 752;
  const canvasH = 1822;
  const dh = Math.round(canvasH * 0.986);
  const dw = Math.max(1, Math.round(box.width * (dh / box.height)));
  let sprite = await sharp(knocked).extract(box).resize(dw, dh, { fit: "fill" }).png().toBuffer();
  let left = Math.round((canvasW - dw) / 2);
  let cropX = 0;
  let cropW = dw;
  if (left < 0) {
    cropX = -left;
    cropW -= cropX;
    left = 0;
  }
  if (left + cropW > canvasW) cropW = canvasW - left;
  cropW = Math.max(1, cropW);
  if (cropX > 0 || cropW < dw) {
    sprite = await sharp(sprite).extract({ left: cropX, top: 0, width: cropW, height: dh }).png().toBuffer();
  }
  const full = await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: sprite, left, top: Math.max(0, canvasH - dh) }])
    .png()
    .toBuffer();
  const faceH = Math.max(1, Math.round(box.height * 0.2));
  const faceW = Math.max(1, Math.min(box.width, Math.round(faceH * (768 / 960))));
  const faceLeft = box.left + Math.max(0, Math.round((box.width - faceW) / 2));
  const closeup = await sharp(knocked)
    .extract({ left: faceLeft, top: box.top, width: faceW, height: Math.min(faceH, box.height) })
    .resize(768, 960, { fit: "cover", position: "top" })
    .png()
    .toBuffer();
  return { full, closeup };
}

function pngData(buf: Buffer) {
  return `data:image/png;base64,${buf.toString("base64")}`;
}

function decodeImage(dataUrl: string) {
  const match = dataUrl.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) throw new Error("不是有效圖片");
  const mime = match[1]!.startsWith("image/png") ? "image/png" : match[1]!;
  const bytes = new Uint8Array(Buffer.from(match[2]!.replace(/\s+/g, ""), "base64"));
  if (bytes.byteLength < 64) throw new Error("圖片太小");
  return { mime, bytes };
}

export async function renderCreationLook(data: {
  gender?: string;
  origin?: string;
  series?: string;
  height?: string;
  physique?: string;
  age?: string;
  kind?: string;
  school?: string;
  profession?: string;
  skinTone?: string;
  faceType?: string;
  hairColor?: string;
  eyeColor?: string;
}) {
  const prompt = standPrompt({
    gender: data.gender,
    origin: data.origin,
    series: data.series,
    height: data.height,
    physique: data.physique,
    age: data.age,
    kind: data.kind,
    school: data.school,
    profession: data.profession,
    skinTone: data.skinTone,
    faceType: data.faceType,
    hairColor: data.hairColor,
    eyeColor: data.eyeColor,
  });
  let image: string;
  try {
    image = await oneImage(
      {
        model: "grok-imagine-image-2.0",
        prompt,
        aspect_ratio: "9:16",
        resolution: "1k",
        quality: "low",
        response_format: "b64_json",
        n: 1,
      },
      "generations",
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (!/aspect|ratio/i.test(msg)) throw error;
    image = await oneImage(
      {
        model: "grok-imagine-image-2.0",
        prompt,
        aspect_ratio: "2:3",
        resolution: "1k",
        quality: "low",
        response_format: "b64_json",
        n: 1,
      },
      "generations",
    );
  }
  image = await ensureFullBody(image);
  const fitted = await fitStandee(Buffer.from(decodeImage(image).bytes));
  return { image, preview: pngData(fitted.full) };
}

export async function reviseCreationSurfaceImage(image: string, note: string) {
  let next = await oneImage(
    {
      model: "grok-imagine-image-2.0",
      prompt: [
        "Edit only the surface of this exact full-body person. Keep the polished Japanese semi-realistic rendering.",
        `Apply only this note: ${note}`,
        "You may change the face, hairstyle, skin colour, and scars or other marks on the skin.",
        "Do not change the clothes, pose, body height, head-to-body proportion, or body shape.",
        "Keep the full body in frame: head, both hands, both legs, and both feet. Do not crop to a portrait or a bust. Keep the eye-level view.",
        "Keep the flat magenta background. One person only.",
      ].join(" "),
      image: { url: image, type: "image_url" },
      resolution: "1k",
      quality: "low",
      response_format: "b64_json",
    },
    "edits",
  );
  next = await ensureFullBody(next);
  const fitted = await fitStandee(Buffer.from(decodeImage(next).bytes));
  return { image: next, preview: pngData(fitted.full) };
}

export async function storeCreationLook(id: string, bodyUrl: string) {
  const cut = await knockAndZoom(bodyUrl);
  const bodyAt = await saveCutoutToDb(id, "body", cut.body, "image/png");
  const zoomAt = await saveCutoutToDb(id, "zoom", cut.zoom, "image/png");
  const src = await saveCharacterPortraitFile(id, cut.zoom, "image/png");
  await ensureHubLoaded();
  const live = findHubCharacter(id);
  if (live) {
    writeHubCharacter({ ...live, portrait: src }, "play", Date.now(), { replacePortrait: true });
    await persistImportedHub();
  }
  return {
    portrait: src,
    bodyPortrait: characterCutoutPath(id, "body", String(bodyAt)),
    zoomPortrait: characterCutoutPath(id, "zoom", String(zoomAt)),
  };
}

export async function creationQuota(userId: string | null | undefined) {
  if (!userId) return { bodyLeft: 0, zoomLeft: 0, bodyLimit: CREATION_BODY_LIMIT, zoomLimit: CREATION_ZOOM_LIMIT };
  const row = await counts(userId);
  return { bodyLeft: row.bodyLeft, zoomLeft: row.zoomLeft, bodyLimit: CREATION_BODY_LIMIT, zoomLimit: CREATION_ZOOM_LIMIT };
}

export async function makeCreationPair(userId: string, data: z.infer<typeof Facts>) {
  const row = await counts(userId);
  const facts = factLine(data);
  const image = await oneImage(
    {
      model: "grok-imagine-image-2.0",
      aspect_ratio: "2:3",
      resolution: "1k",
      quality: "medium",
      response_format: "b64_json",
      n: 1,
      prompt: `${standPrompt(data)} ${facts}`,
    },
    "generations",
  );
  return { images: [image], bodyLeft: 0, zoomLeft: row.zoomLeft };
}

export async function makeCreationZoom(userId: string, imageUrl: string) {
  const row = await counts(userId);
  if (row.zoomLeft <= 0) throw new Error(`特寫已用完 ${CREATION_ZOOM_LIMIT} 次`);
  const image = await oneImage(
    {
      model: "grok-imagine-image-2.0",
      prompt:
        "Turn this into one waist-up portrait of the exact same character. Keep the same face, hair, clothes, and art style. Frame from the top of the hair down to just above the waist. Include the whole head, neck, shoulders, chest, and upper arms. Do not show the hips, legs, or feet. Crisp hard edges. No white outline, no sticker border, no halo, no text. Background is one flat color #00b140 with no gradient. One person only.",
      image: { url: imageUrl, type: "image_url" },
      resolution: "2k",
      quality: "medium",
      response_format: "b64_json",
    },
    "edits",
  );
  await saveCounts(row.key, row.body, row.zoom + 1);
  return { image, zoomLeft: row.zoomLeft - 1 };
}

export async function attachCreationPortraits(id: string, bodyUrl: string, zoomUrl?: string) {
  const cut = zoomUrl ? null : await knockAndZoom(bodyUrl);
  const body = cut ? { mime: "image/png" as const, bytes: cut.body } : decodeImage(bodyUrl);
  const zoom = cut ? { mime: "image/png" as const, bytes: cut.zoom } : decodeImage(zoomUrl!);
  const bodyAt = await saveCutoutToDb(id, "body", body.bytes, body.mime);
  const zoomAt = await saveCutoutToDb(id, "zoom", zoom.bytes, zoom.mime);
  const src = await saveCharacterPortraitFile(id, zoom.bytes, zoom.mime);
  await ensureHubLoaded();
  const live = findHubCharacter(id);
  if (live) {
    writeHubCharacter({ ...live, portrait: src }, "play", Date.now(), { replacePortrait: true });
    await persistImportedHub();
  }
  return {
    portrait: src,
    bodyPortrait: characterCutoutPath(id, "body", String(bodyAt)),
    zoomPortrait: characterCutoutPath(id, "zoom", String(zoomAt)),
  };
}

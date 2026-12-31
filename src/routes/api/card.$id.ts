import { createFileRoute } from "@tanstack/react-router";
import { ensureHubLoaded, findHubCharacter, writeHubCharacter } from "@/lib/sheet/hub";
import { applyStat } from "@/lib/sheet/parse";
import { savePlaySnapshot } from "@/lib/sheet/play-db";
import { baseAttributeValue, baseBodyValue, partMaxFromBody, totalHpFromBody } from "@/lib/sheet/hp-rules";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { cardZoomUrl } from "@/lib/sheet/close-url.server";
import { portraitFileKey } from "@/lib/sheet/portrait-url";
import { cashBalance } from "@/lib/sheet/cash";
import type { Character } from "@/lib/sheet/types";

function score(character: Character, name: string) {
  const row = (character.attributes ?? []).find((item) => item.skillName.trim() === name || item.name.trim() === name);
  return baseAttributeValue(row);
}

function savedArt(id: string, kind: "zoom" | "body") {
  const file = join(process.cwd(), ".data/hub/card-art", `${portraitFileKey(id)}-${kind}.png`);
  if (!existsSync(file)) return "";
  return `/api/card-art/${encodeURIComponent(id)}?kind=${kind}&v=${Math.round(statSync(file).mtimeMs)}`;
}

function previousArt(character: Character, kind: "zoom" | "body") {
  const id = character.tabId;
  const saved = savedArt(id, kind);
  if (saved) return saved;
  // 卡上 filler 圖優先過 CDN；hub 清走 zoom/body 時由 portrait 推導。
  const cardArt = kind === "zoom" ? character.zoomPortrait : character.bodyPortrait;
  if (cardArt?.startsWith("/assets/filler28/")) return cardArt;
  const fillerBase = character.portrait?.trim().match(/^\/assets\/filler28\/([A-Za-z0-9_-]+)\.webp$/)?.[1];
  if (fillerBase) return `/assets/filler28/${fillerBase}-${kind === "zoom" ? "close" : "full"}.webp`;
  if (id.trim().toLowerCase() === "amy-01") {
    return kind === "zoom" ? cardZoomUrl(id) : "/assets/amy-default-full.webp";
  }
  return kind === "zoom"
    ? cardZoomUrl(id)
    : `https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/cutouts/${encodeURIComponent(id)}/${kind}.png`;
}

function carried(current: number, oldMax: number, nextMax: number) {
  const missing = Math.max(0, Math.round(oldMax) - Math.round(current));
  return Math.max(0, Math.min(nextMax, nextMax - missing));
}

export const Route = createFileRoute("/api/card/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        await ensureHubLoaded();
        const character = findHubCharacter(decodeURIComponent(params.id));
        if (!character) return new Response("找不到角色", { status: 404 });
        const body = baseBodyValue(character);
        const sense = score(character, "感知");
        const spirit = score(character, "精神");
        const knowledge = score(character, "知識");
        const totalHp = totalHpFromBody(body);
        const energyMax = 3 + sense;
        const stressMax = Math.min(5, Math.max(0, 2 + spirit));
        const strategyMax = Math.max(0, knowledge);
        const storedStressMax = Math.round(Number(character.stress?.max) || 0);
        const storedStress = Math.round(Number(character.stress?.current) || 0);
        const stressCurrent = storedStress > 5 || (storedStress > 0 && storedStress === storedStressMax && storedStressMax > 5)
          ? 0
          : Math.max(0, Math.min(stressMax, storedStress));
        const caps = partMaxFromBody(body);
        const partKeys = ["head", "torso", "lhand", "rhand", "lfoot", "rfoot"] as const;
        const partCurrent = Object.fromEntries(partKeys.map((id) => {
          const cap = caps[id];
          const raw = character.parts ? Number(character.parts[id]) : cap;
          const current = Number.isFinite(raw) ? Math.max(0, Math.min(cap, Math.round(raw))) : cap;
          return [id, current];
        }));
        return Response.json({
          id: character.tabId,
          name: character.name,
          occupation: character.occupation,
          origin: character.origin,
          height: character.height,
          age: character.age,
          gender: character.gender,
          physique: character.physique,
          personality: (character.personality ?? []).filter(Boolean),
          bio: character.bio,
          affiliation: character.affiliation,
          elementName: character.elementName,
          cash: cashBalance(character),
          skillAdjustments: Object.fromEntries(
            (character.specialties ?? [])
              .map((row) => [row.label, Number(row.value)] as const)
              .filter((row) => row[0] && Number.isFinite(row[1]) && row[1] !== 0),
          ),
          portrait: character.portrait,
          zoomCutout: previousArt(character, "zoom"),
          bodyCutout: previousArt(character, "body"),
          hpCurrent: carried(character.hp?.current ?? totalHp, character.hp?.max ?? totalHp, totalHp),
          energyCurrent: carried(character.energy?.current ?? energyMax, character.energy?.max ?? energyMax, energyMax),
          stressCurrent: Math.max(0, Math.min(stressMax, Math.round(character.stress?.current ?? 0))),
          armor: character.armor ?? 0,
          body,
          totalHp,
          energyMax,
          stressMax,
          strategyMax,
          stressCap: Number.isFinite(Number(character.stress?.max)) ? Number(character.stress.max) : stressMax,
          partMax: caps,
          partCurrent,
          attributes: (character.attributes ?? []).map((row) => ({
            name: row.skillName,
            value: row.skillValue || row.value || 0,
          })),
        });
      },
      POST: async ({ params, request }) => {
        await ensureHubLoaded();
        const character = findHubCharacter(decodeURIComponent(params.id));
        if (!character) return new Response("找不到角色", { status: 404 });
        const body = await request.json().catch(() => null) as { hp?: number; stress?: number; energy?: number } | null;
        if (!body) return Response.json({ error: "沒有資料" }, { status: 400 });
        let next = character;
        if (Number.isFinite(body.hp)) next = applyStat(next, "hp", Math.round(body.hp as number));
        if (Number.isFinite(body.stress)) next = applyStat(next, "stress", Math.round(body.stress as number));
        if (Number.isFinite(body.energy)) next = applyStat(next, "energy", Math.round(body.energy as number));
        const at = Date.now();
        writeHubCharacter(next, "play", at);
        await savePlaySnapshot(next, at);
        return Response.json({ ok: true, hp: next.hp, stress: next.stress, energy: next.energy });
      },
    },
  },
});

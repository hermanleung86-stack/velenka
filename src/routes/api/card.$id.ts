import { createFileRoute } from "@tanstack/react-router";
import { ensureHubLoaded, findHubCharacter, writeHubCharacter } from "@/lib/sheet/hub";
import { applyStat } from "@/lib/sheet/parse";
import { savePlaySnapshot } from "@/lib/sheet/play-db";
import { baseAttributeValue, baseBodyValue, partMaxFromBody, totalHpFromBody } from "@/lib/sheet/hp-rules";
import { loadCutoutFromDb } from "@/lib/sheet/portrait-db";
import type { Character } from "@/lib/sheet/types";

function score(character: Character, name: string) {
  const row = (character.attributes ?? []).find((item) => item.skillName.trim() === name || item.name.trim() === name);
  return baseAttributeValue(row);
}

function carried(current: number, oldMax: number, nextMax: number) {
  const missing = Math.max(0, Math.round(oldMax) - Math.round(current));
  return Math.max(0, Math.min(nextMax, nextMax - missing));
}

function cutout(id: string, kind: "zoom" | "body") {
  return `https://cdn.jsdelivr.net/gh/hermanleung86-stack/velenka-art@main/cutouts/${encodeURIComponent(id)}/${kind}.png`;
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
        const totalHp = totalHpFromBody(body);
        const energyMax = 3 + sense;
        const stressMax = 2 + spirit;
        const caps = partMaxFromBody(body);
        const [zoomRow, bodyRow, wornZoomRow, wornBodyRow] = await Promise.all([
          loadCutoutFromDb(character.tabId, "zoom").catch(() => null),
          loadCutoutFromDb(character.tabId, "body").catch(() => null),
          loadCutoutFromDb(character.tabId, "wornzoom").catch(() => null),
          loadCutoutFromDb(character.tabId, "worn").catch(() => null),
        ]);
        const cutoutUrl = (kind: "zoom" | "body" | "worn" | "wornzoom", row: { updatedAt: number } | null, fileKind?: "zoom" | "body") =>
          row
            ? `/api/character-cutout/${encodeURIComponent(character.tabId)}?kind=${kind}&v=${row.updatedAt}`
            : fileKind
              ? cutout(character.tabId, fileKind)
              : null;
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
          portrait: character.portrait,
          zoomCutout: cutoutUrl("wornzoom", wornZoomRow) || cutoutUrl("zoom", zoomRow, "zoom"),
          bodyCutout: cutoutUrl("worn", wornBodyRow) || cutoutUrl("body", bodyRow, "body"),
          hpCurrent: carried(character.hp?.current ?? totalHp, character.hp?.max ?? totalHp, totalHp),
          energyCurrent: carried(character.energy?.current ?? energyMax, character.energy?.max ?? energyMax, energyMax),
          stressCurrent: Math.max(0, Math.min(stressMax, Math.round(character.stress?.current ?? 0))),
          armor: character.armor ?? 0,
          elementName: character.elementName,
          body,
          totalHp,
          energyMax,
          stressMax,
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

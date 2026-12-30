import { createFileRoute } from "@tanstack/react-router";
import { ensureHubLoaded, flushHub, persistImportedHub, writeHubCharacter } from "@/lib/sheet/hub";
import { ensureCharacter } from "@/lib/sheet/parse";
import { toPhysique } from "@/lib/sheet/physique";
import { emptyStressBreaks } from "@/lib/sheet/stress-break";
import { sealBatch1Vitals } from "@/lib/sheet/vitals";
import type { Character } from "@/lib/sheet/types";

const ATTRS = ["體術", "靈巧", "感知", "社交", "知識", "精神"] as const;

function text(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function num(value: unknown, min: number, max: number, fallback: number) {
  if (value == null || String(value).trim() === "") return fallback;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function fromBuilder(raw: Record<string, unknown>, tabId: string): Character {
  const attrs = raw.attributes && typeof raw.attributes === "object" ? raw.attributes as Record<string, unknown> : {};
  const mods = raw.skillModifiers && typeof raw.skillModifiers === "object" ? raw.skillModifiers as Record<string, unknown> : {};
  const traits = Array.isArray(raw.selectedTraits) ? raw.selectedTraits.map((item) => text(item, 24)).filter(Boolean).slice(0, 8) : [];
  const mage = text(raw.kind, 20) === "術士";
  const school = text(raw.school, 20);
  const profession = text(raw.profession, 40);
  const kind = text(raw.kind, 20);
  const gender = text(raw.gender, 20);
  const height = num(raw.height, 145, 185, 0);
  const physique = toPhysique(text(raw.physique, 40) || text(raw.weight, 40), gender, height ? String(height) : "");
  const age = num(raw.age, 1, 120, 0);
  const specialties = Object.entries(mods)
    .map(([label, value]) => ({ label: text(label, 40), value: String(num(value, -6, 6, 0)) }))
    .filter((row) => row.label && row.value !== "0")
    .slice(0, 40);
  const series = text(raw.series, 40);
  const role = series === "術士學院" ? "學生" : series || kind;
  const draft = ensureCharacter({
    tabId,
    title: text(raw.name, 40),
    name: text(raw.name, 40),
    tags: [role, mage ? "術士" : "普通", text(raw.origin, 20)].filter(Boolean),
    age: age ? String(age) : "",
    gender,
    physique,
    height: height ? `${height}cm` : "",
    occupation: profession || role,
    traits,
    affiliation: series,
    origin: text(raw.origin, 20),
    alignment: [text(raw.moral, 20), text(raw.order, 20)].filter(Boolean).join("·"),
    legality: "",
    wealth: "",
    bio: text(raw.story, 8000),
    followers: "",
    specialties,
    weakness: null,
    attributes: ATTRS.map((name) => {
      const value = num(attrs[name], 0, 9, 2);
      return { name, value, skillName: name, skillValue: value, specialties: [] };
    }),
    weapons: [],
    armors: [],
    elementProficiency: 0,
    elementIcon: "",
    elementName: mage ? school : "",
    personality: traits,
    cantrips: [],
    spells: [],
    items: [],
    classTraits: [],
    subordinates: [],
    relationships: [],
    quickActions: [],
    reactions: [],
    socialActions: [],
    sessionLogs: [],
    portrait: null,
    vitalsFormula: 3,
    coreRebuild: 1,
    coreRebuildAt: Date.now(),
  });
  const sealed = sealBatch1Vitals(draft);
  return {
    ...sealed,
    hp: { ...sealed.hp, current: sealed.hp.max },
    energy: { ...sealed.energy, current: sealed.energy.max },
    stress: { ...sealed.stress, current: 0 },
    stressTemp: 0,
    stressBreaks: emptyStressBreaks(),
    downed: false,
    partMarks: undefined,
  };
}

export const Route = createFileRoute("/api/builder")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.json().catch(() => null) as Record<string, unknown> | null;
        if (raw?.schema === "velenka-look-v1") {
          const { renderCreationLook, reviseCreationSurfaceImage } = await import("@/lib/sheet/creation-portrait.server");
          try {
            if (text(raw.action, 20) === "revise") {
              const image = text(raw.image, 8_000_000);
              const note = text(raw.note, 200);
              if (!image || !note) return Response.json({ error: "請寫要改的表面特徵" }, { status: 400 });
              return Response.json(await reviseCreationSurfaceImage(image, note));
            }
            return Response.json(
              await renderCreationLook({
                gender: text(raw.gender, 20),
                origin: text(raw.origin, 20),
                series: text(raw.series, 40),
                height: text(raw.height, 20),
                physique: text(raw.physique, 40),
                age: text(raw.age, 20),
                kind: text(raw.kind, 20),
                school: text(raw.school, 20),
                profession: text(raw.profession, 40),
                skinTone: text(raw.skinTone, 20),
                faceType: text(raw.faceType, 20),
                hairColor: text(raw.hairColor, 20),
                eyeColor: text(raw.eyeColor, 20),
              }),
            );
          } catch (error) {
            return Response.json({ error: error instanceof Error ? error.message : "沒有生成" }, { status: 400 });
          }
        }
        if (!raw || raw.schema !== "velenka-character-v1") {
          return Response.json({ error: "不是角色建造器的檔案" }, { status: 400 });
        }
        const name = text(raw.name, 40);
        if (!name) return Response.json({ error: "請先填名字" }, { status: 400 });
        await ensureHubLoaded();
        const tabId = `b${Date.now().toString(36)}-1`;
        const sealed = fromBuilder({ ...raw, name }, tabId);
        const written = writeHubCharacter(sealed, "play", Date.now(), { replaceCard: true, keepNames: true });
        await flushHub();
        await persistImportedHub();
        const look = text(raw.look, 8_000_000);
        if (look.startsWith("data:image/")) {
          try {
            const { storeCreationLook } = await import("@/lib/sheet/creation-portrait.server");
            await storeCreationLook(written.tabId, look);
          } catch {
            /* character stays; portrait can be missing */
          }
        }
        return Response.json({ id: written.tabId, name: written.name || name });
      },
    },
  },
});

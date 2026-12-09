import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BodyHp } from "@/components/character/body-hp";
import { HarmPanel } from "@/components/character/harm-panel";
import { baseBodyValue, partMaxFromBody, type PartKey } from "@/lib/sheet/hp-rules";
import { applySheetAction, freshSheetCharacter, partApOf, type SheetAction } from "@/lib/sheet/sheet-play";

export const Route = createFileRoute("/damage-demo")({
  head: () => ({ meta: [{ title: "生命卡試玩 · VELENKA" }, { name: "robots", content: "noindex" }] }),
  component: DamageDemo,
});

function demoCharacter() {
  const character = freshSheetCharacter();
  return {
    ...character,
    name: "林測",
    parts: partMaxFromBody(baseBodyValue(character)),
    gear: character.gear && {
      ...character.gear,
      armor: character.gear.armor && { ...character.gear.armor, groups: { head: 0, torso: 2, hands: 2, feet: 0 } },
      shield: character.gear.shield && { ...character.gear.shield, equipped: true },
    },
  };
}

function DamageDemo() {
  const [character, setCharacter] = useState(demoCharacter);
  const [part, setPart] = useState<PartKey | null>(null);

  function apply(action: SheetAction) {
    const result = applySheetAction(character, action, {});
    if ("error" in result) return result;
    setCharacter(result.character);
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-5">
      <header className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl">生命卡試玩</h1>
          <p className="mt-1 text-sm text-muted">林測 · 按部位的「−」試扣血</p>
        </div>
        <button type="button" className="h-11 shrink-0 rounded-[var(--radius-sm)] border border-border px-3 text-sm" onClick={() => {
          setCharacter(demoCharacter());
          setPart(null);
        }}>重設角色</button>
      </header>
      <BodyHp
        hp={character.hp}
        parts={character.parts}
        caps={partMaxFromBody(baseBodyValue(character))}
        parallelTotal={character.hp}
        partAp={partApOf(character)}
        locked={false}
        editing={false}
        onChange={() => {}}
        onMinus={setPart}
        onPlus={(target) => apply({ kind: "restore", id: crypto.randomUUID(), part: target })}
        selectedPart={part}
        damagePanel={part && <HarmPanel key={part} character={character} part={part} onClose={() => setPart(null)} onCommit={apply} />}
      />
      <p className="mt-3 text-sm text-muted">重新載入會復原測試角色。</p>
    </main>
  );
}

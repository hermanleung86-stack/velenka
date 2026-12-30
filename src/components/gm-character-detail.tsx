import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { DRESS_FX } from "@/components/dress-fx";
import { isSeriesBaseSrc, DISTRICT_SCENES } from "@/lib/scenes";
import { getBgUnlocksFn } from "@/lib/sheet/admin-desks";
import { ownerLooksFn } from "@/lib/sheet/account";
import { weaponById } from "@/lib/sheet/gear";
import { cashBalance } from "@/lib/sheet/cash";
import { StickyPortrait } from "@/components/sticky-portrait";
import { loadCharacterFn } from "@/lib/sheet/server";
import { listWardrobeFn, missionUnlockId, unlockKind } from "@/lib/sheet/wardrobe";
import { listMissionsFn } from "@/lib/sheet/missions";
import { readTheme, THEMES } from "@/lib/theme";
import { starterSuitId, starterSuitName } from "@/lib/starter-suit";

// 後臺角色庫：㩒一個角色，一屏睇齊道具／裝備／現金／解鎖背景／
// 更衣室 item／theme／特效。只顯示。

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-[var(--radius-sm)] border border-border p-2.5">
      <p className="kicker">
        {title}
        {count != null ? <span className="ml-1 tabular-nums text-muted">{count}</span> : null}
      </p>
      <div className="mt-1.5 text-[13px] leading-snug">{children}</div>
    </section>
  );
}

function Chips({ items, empty = "冇" }: { items: string[]; empty?: string }) {
  if (items.length === 0) return <span className="text-muted">{empty}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {items.slice(0, 24).map((item, index) => (
        <span key={`${item}-${index}`} className="rounded-full bg-elevated px-2 py-0.5 text-xs">
          {item}
        </span>
      ))}
      {items.length > 24 ? <span className="px-1 text-xs text-muted">+{items.length - 24}</span> : null}
    </span>
  );
}

export function GmCharacterDetail({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const character = useQuery({
    queryKey: ["gm-edit-character", tabId],
    queryFn: () => loadCharacterFn({ data: { id: tabId } }),
  });
  const bgUnlocks = useQuery({
    queryKey: ["bg-unlocks", tabId],
    queryFn: () => getBgUnlocksFn({ data: { tabId } }),
  });
  const wardrobe = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn() });
  const ownerLooks = useQuery({
    queryKey: ["owner-looks", tabId],
    queryFn: () => ownerLooksFn({ data: { id: tabId } }),
  });
  const missions = useQuery({ queryKey: ["missions"], queryFn: () => listMissionsFn() });
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.innerWidth < 1024) rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [tabId, character.data]);

  if (character.isLoading) {
    return (
      <section ref={rootRef} className="panel scroll-mt-14 p-4" aria-label="角色詳情">
        <p className="text-sm text-muted">載入角色中…</p>
      </section>
    );
  }
  if (character.isError || !character.data) {
    return (
      <section ref={rootRef} className="panel scroll-mt-14 p-4" aria-label="角色詳情">
        <p className="text-sm text-hp">角色載入失敗。</p>
        <button type="button" onClick={onClose} className="mt-3 h-10 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm">
          關閉
        </button>
      </section>
    );
  }

  const c = character.data;
  const look = c.downtime?.look;
  const visited = (bgUnlocks.data ?? []).filter((row) => !isSeriesBaseSrc(row.src));
  const wardrobeName = new Map((wardrobe.data ?? []).map((row) => [row.id, `${row.kind}・${row.name}`]));
  const nameOf = (id: string) => wardrobeName.get(id) ?? id;
  const fxLabel = DRESS_FX.find((row) => row.id === look?.fx)?.label;
  const themeLabel = THEMES.find((row) => row.id === readTheme())?.label ?? readTheme();
  const worn = [
    look?.clothes ? `衫：${look.clothes}` : "",
    look?.coat ? `外套：${look.coat}` : "",
    look?.hair ? `髮型：${look.hair}` : "",
    look?.hat ? `帽：${look.hat}` : "",
    look?.shoes ? `鞋：${look.shoes}` : "",
    look?.accessory ? `飾品：${look.accessory}` : "",
    look?.expression ? `表情：${look.expression}` : "",
    look?.face ? `面：${look.face}` : "",
    look?.pose ? `姿勢：${look.pose}` : "",
    look?.motion ? `動作：${look.motion}` : "",
    look?.build ? `身形：${look.build}` : "",
  ].filter(Boolean).map((t)=>{const [k,v]=t.split("：");return `${k}：${wardrobeName.get(v)??v}`;});
  const blocked = new Set([...(look?.blocked ?? []), ...(ownerLooks.data?.blockedLooks ?? [])]);
  const wardrobeUnlocked = [...new Set([
    ...(look?.unlocked ?? []),
    ...(look?.clothesUnlocked ?? []),
    ...(look?.hairUnlocked ?? []),
    ...(look?.facesUnlocked ?? []),
    ...(ownerLooks.data?.looks ?? []),
  ])].filter((id) => !blocked.has(id));
  const wardrobeBgs = wardrobeUnlocked.map((id) => (wardrobe.data ?? []).find((r) => r.id === id))
    .filter((r) => r?.kind === "背景" && !(r.src && visited.some((v) => v.src === r.src)));
  const blob = `${c.occupation} ${c.tags.join(" ")} ${c.bio} ${c.affiliation}`;
  const extraUnlocked = (wardrobe.data ?? []).filter((row) => {
    if (blocked.has(row.id) || wardrobeUnlocked.includes(row.id)) return false;
    const kind = unlockKind(row.unlock);
    if (kind === "mission") return (missions.data ?? []).some((m) => m.id === missionUnlockId(row.unlock) && m.done.includes(c.tabId));
    if (kind === "text") return blob.includes(row.unlock);
    return false;
  }).map((row) => row.id);
  const allUnlocked = [...wardrobeUnlocked, ...extraUnlocked];
  const basicUnlocked = (wardrobe.data ?? []).filter((row) => row.id === starterSuitId(c.origin || "", c.gender || "") && !blocked.has(row.id));
  const gear = c.gear;
  const equipment = [
    ...c.weapons.map((w) => [w.name, w.damage ? `傷 ${w.damage}` : "", w.range].filter(Boolean).join("・")),
    ...c.armors.map((a) => [a.name, a.armor ? `甲 ${a.armor}` : ""].filter(Boolean).join("・")),
    ...(gear?.armor ? [`防具 AP ${gear.armor.ap}・耐久 ${gear.armor.durability}${gear.armor.equipped ? "・穿著中" : ""}`] : []),
    ...(gear?.hands ?? []).map((h) => `${weaponById(h.templateId)?.name ?? h.templateId}・耐久 ${h.durability}`),
    ...(gear?.pack ?? []).map((item) => item.name),
    ...(gear?.storage ?? []).map((item) => `${item.name}（Storage）`),
    ...(gear?.shield ? [`盾 ${gear.shield.size}・耐久 ${gear.shield.durability}${gear.shield.equipped ? "・裝備中" : ""}`] : []),
  ].filter(Boolean);

  return (
    <section ref={rootRef} className="panel scroll-mt-14 p-3" aria-label={`角色詳情：${c.name}`}>
      <div className="flex items-start gap-3">
        <span className="relative size-16 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-elevated">
          <StickyPortrait id={tabId} src={c.portrait} alt="" fallback={c.name} className="size-16 object-cover object-top" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-serif text-xl leading-tight">{c.name || tabId}</h3>
        </div>
        <button type="button" onClick={onClose} className="h-9 shrink-0 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm">
          關閉
        </button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Section title="現金／財富">
          現金 <span className="tabular-nums font-semibold">{cashBalance(c)}</span>
          {c.wealth ? <span className="text-muted"> · {c.wealth}</span> : null}
          {c.downtime?.blackMarketAccess ? <span className="text-muted"> · 黑市可入</span> : null}
        </Section>
        <Section title="道具" count={c.items.length}>
          <Chips items={c.items} />
        </Section>
        <Section title="裝備" count={equipment.length}>
          <Chips items={equipment} />
        </Section>
        <Section title="解鎖背景" count={visited.length + wardrobeBgs.length}>
          <span className="flex flex-wrap gap-1.5">
                        {visited.slice(0, 12).map((row) => (
              <span key={row.src} className="relative overflow-hidden rounded-[var(--radius-sm)]">
                <img src={row.src} alt="" className="h-12 w-20 object-cover" />
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-1 text-[10px] leading-4 text-white">
                  {row.label || DISTRICT_SCENES.find((item) => item.src === row.src)?.label || "去過的地點"}
                </span>
              </span>
            ))}
            {visited.length > 12 ? <span className="self-center text-xs text-muted">+{visited.length - 12}</span> : null}
            {bgUnlocks.isLoading ? <span className="text-muted">載入中…</span> : bgUnlocks.isError ? <span className="text-hp">載入失敗</span> : visited.length === 0 && wardrobeBgs.length === 0 ? <span className="text-muted">冇</span> : null}
          </span>
          {wardrobeBgs.length > 0 ? (
            <p className="mt-1"><Chips items={wardrobeBgs.map((r) => r!.name)} /></p>
          ) : null}
          {look?.scene ? <p className="mt-1 truncate text-xs text-muted">而家用緊：{DISTRICT_SCENES.find((i) => i.src === look.scene)?.label ?? visited.find((r) => r.src === look.scene)?.label ?? "自選背景"}</p> : null}
        </Section>
        <Section title="更衣室" count={new Set([...allUnlocked, ...basicUnlocked.map((r) => r.id)]).size}>
          {worn.length > 0 ? <Chips items={worn} /> : <span className="text-muted">冇</span>}
          {allUnlocked.length > 0 ? (
            <p className="mt-1.5">
              <span className="text-xs text-muted">已解鎖 </span>
              <Chips items={allUnlocked.map(nameOf)} />
            </p>
          ) : null}
          {basicUnlocked.length > 0 ? <p className="mt-1.5"><Chips items={[starterSuitName(c.origin || "")]} /></p> : null}
          {wardrobe.isLoading || ownerLooks.isLoading ? <p className="mt-1 text-xs text-muted">載入中…</p> : wardrobe.isError || ownerLooks.isError ? <p className="mt-1 text-xs text-hp">載入失敗</p> : null}
        </Section>
        <Section title="Theme／特效">
          <Chips
            items={[
              `Theme：${themeLabel}`,
              `特效：${fxLabel ?? "冇"}`,
            ]}
          />
        </Section>
        <Section title="稱號" count={new Set([...(c.downtime?.titleUnlocked ?? []), ...(c.downtime?.titleWorn ?? [])]).size}>
          <Chips
            items={[
              ...(c.downtime?.titleWorn ?? []).map((t) => `戴緊・${t}`),
              ...(c.downtime?.titleUnlocked ?? []).filter((t) => !(c.downtime?.titleWorn ?? []).includes(t)),
            ]}
          />
        </Section>
        <Section title="術法" count={c.spells.length + c.cantrips.length}>
          <Chips items={[...c.cantrips.map((s) => s.name), ...c.spells.map((s) => s.name)].filter(Boolean)} />
        </Section>
        <Section title="關係" count={c.relationships.length}>
          <Chips items={c.relationships.map((r) => [r.name, r.relation].filter(Boolean).join("・"))} />
        </Section>
      </div>
    </section>
  );
}

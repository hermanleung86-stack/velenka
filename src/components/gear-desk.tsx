import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AMMO_SUPPLY_UNCONFIRMED,
  ARMOR_TABLE,
  KNOWN_SLOTS,
  LEGALITY_TEXT,
  SHIELDS,
  WEAPONS,
  allocationOk,
  applyDurability,
  armorGroupCap,
  canPack,
  claimIssued,
  emptyGroups,
  emptyLoadout,
  gearTemps,
  handsUsed,
  hpAfterGearTemp,
  packSlots,
  qualityListPrice,
  qualityMaxDurability,
  repairCostShield,
  repairCostWeaponArmor,
  setArmorGroups,
  weaponById,
  type GearLoadout,
  type GearQuality,
  type HeldShield,
} from "@/lib/sheet/gear";

const QUALITY_LABEL: Record<GearQuality, string> = {
  poor: "劣質",
  standard: "普通",
  fine: "優良",
  professional: "專業",
  special: "特殊",
};

export function GearDesk() {
  const [loadout, setLoadout] = useState<GearLoadout>(() => {
    const next = emptyLoadout();
    next.armor = {
      ap: 6,
      quality: "standard",
      durability: 10,
      groups: { head: 3, torso: 3, hands: 0, feet: 0 },
      equipped: true,
      ownership: "personal",
      hold: "allowed",
      carry: "allowed",
      use: "allowed",
    };
    next.shield = { size: "medium", durability: 4, equipped: true, ownership: "personal", hold: "allowed", carry: "allowed", use: "unset" };
    return next;
  });
  const [weaponId, setWeaponId] = useState("dagger");
  const [quality, setQuality] = useState<GearQuality>("standard");
  const [notice, setNotice] = useState("這是試算畫面。不會改任何角色卡，也不會把舊裝備自動換掉。");
  const [restore, setRestore] = useState(1);
  const weapon = weaponById(weaponId);
  const temps = gearTemps(loadout);
  const hp = hpAfterGearTemp(5, loadout);
  const bag = packSlots(loadout);
  const armorCheck = loadout.armor ? allocationOk(loadout.armor.ap, loadout.armor.groups) : null;
  const weaponMax = quality === "special" ? null : qualityMaxDurability(quality);
  const held = loadout.hands[0];
  const heldTemplate = held ? weaponById(held.templateId) : null;
  const repairWeapon = useMemo(() => {
    if (!heldTemplate) return null;
    return repairCostWeaponArmor(heldTemplate.listPrice, restore);
  }, [heldTemplate, restore]);
  const repairShield = loadout.shield ? repairCostShield(SHIELDS[loadout.shield.size].price, restore, SHIELDS[loadout.shield.size].durability) : null;

  function equipWeapon() {
    if (!weapon || weaponMax == null) {
      setNotice(weapon?.id === "fists" ? "拳腳沒有耐久。" : "特殊品質要個別設計，這裡不替它填耐久或售價。");
      return;
    }
    const hands = (weapon.hands ?? 0) + (loadout.shield?.equipped ? SHIELDS[loadout.shield.size].hands : 0);
    if (hands > 2) {
      setNotice("兩隻手不夠。先卸下盾或換單手武器。");
      return;
    }
    setLoadout({
      ...loadout,
      hands: [
        {
          id: "held",
          templateId: weapon.id,
          quality,
          durability: weapon.kind === "unarmed" ? 0 : weaponMax,
          ownership: "personal",
          hold: "unset",
          carry: "unset",
          use: "unset",
        },
      ],
    });
    setNotice(`${weapon.name} 拿在手上，不佔背包。固定傷害 ${weapon.damage}，破甲 ${weapon.pierce}，攻擊 ${weapon.attacks} 次。沒有傷害骰，也沒有常規換彈。`);
  }

  function changeAp(ap: number) {
    if (!loadout.armor) return;
    if (loadout.inCombat) {
      setNotice("戰鬥中不能重配 AP。");
      return;
    }
    const groups = emptyGroups();
    groups.torso = Math.min(ap, armorGroupCap(ap));
    setLoadout({ ...loadout, armor: { ...loadout.armor, ap, groups, durability: Math.min(loadout.armor.durability, qualityMaxDurability(loadout.armor.quality) ?? loadout.armor.durability) } });
  }

  function patchGroup(key: keyof ReturnType<typeof emptyGroups>, value: number) {
    if (!loadout.armor) return;
    const groups = { ...loadout.armor.groups, [key]: value };
    const next = setArmorGroups(loadout.armor, groups, loadout.inCombat);
    setNotice(next.ok ? "分配已更新。雙手和雙腳各只計一次。" : next.reason);
    if (next.ok) setLoadout({ ...loadout, armor: next.armor });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <p className="kicker">Batch 2 · Playtest Baseline</p>
      <h1 className="mt-1 font-serif text-3xl leading-tight">武器、護甲、盾與背包</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{notice}</p>
      <p className="mt-2 text-sm">
        基本體術 5 的最大生命仍是 {hp.maxHp}。現在體術／靈巧 Temp 是 {temps.body}／{temps.dex}，只作狀態，不加進屬性，也不改最大生命或 Energy。
      </p>

      <section className="mt-6">
        <h2 className="font-serif text-xl">武器 V6</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <select className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2 text-sm" value={weaponId} onChange={(event) => setWeaponId(event.target.value)}>
            {WEAPONS.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name} · 傷 {row.damage} · {row.shop ? `${qualityListPrice(row.listPrice, "standard") ?? row.listPrice}` : "估值，非一般商店"}
              </option>
            ))}
          </select>
          <select className="rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-2 text-sm" value={quality} onChange={(event) => setQuality(event.target.value as GearQuality)}>
            {(Object.keys(QUALITY_LABEL) as GearQuality[]).map((key) => (
              <option key={key} value={key}>{QUALITY_LABEL[key]}</option>
            ))}
          </select>
          <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" onClick={equipWeapon}>
            裝備到手
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => setLoadout({ ...loadout, hands: [] })}>
            卸下
          </button>
        </div>
        {weapon ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {weapon.zone} Zone，{weapon.hands === 0 ? "可不佔手" : `${weapon.hands} 手`}，{weapon.attacks} 次攻擊。合法性 {weapon.legality}。
            {weapon.shop ? ` 普通品質 ${weapon.listPrice}。` : " 這是估值，不是一般商店售價。"}
            {weapon.legality === "L3-L4" ? " 步槍到底是 L3 還是 L4 仍待確認。" : ""}
            {held ? ` 手上耐久 ${held.durability}${weaponMax ? `／${held.quality === quality ? weaponMax : qualityMaxDurability(held.quality) ?? "個別"}` : ""}。` : ""}
          </p>
        ) : null}
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">統一護甲 V4</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {ARMOR_TABLE.map((row) => (
            <button key={row.ap} type="button" className={loadout.armor?.ap === row.ap ? "rounded-[var(--radius-sm)] bg-fg px-2 py-1 text-sm text-bg" : "rounded-[var(--radius-sm)] border border-border px-2 py-1 text-sm"} onClick={() => changeAp(row.ap)}>
              AP{row.ap}
            </button>
          ))}
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-sm" onClick={() => setLoadout({ ...loadout, inCombat: !loadout.inCombat })}>
            {loadout.inCombat ? "戰鬥中" : "戰鬥外"}
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-2 py-1 text-sm" onClick={() => loadout.armor && setLoadout({ ...loadout, armor: { ...loadout.armor, equipped: !loadout.armor.equipped } })}>
            {loadout.armor?.equipped ? "脫下護甲" : "穿上護甲"}
          </button>
        </div>
        {loadout.armor ? (
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {(["head", "torso", "hands", "feet"] as const).map((key) => (
              <label key={key} className="block">
                <span className="text-xs text-muted">{key === "head" ? "頭" : key === "torso" ? "軀幹" : key === "hands" ? "雙手" : "雙腳"}</span>
                <input className="mt-1 w-full rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1" type="number" min={0} max={armorGroupCap(loadout.armor?.ap ?? 0)} value={loadout.armor?.groups[key] ?? 0} onChange={(event) => patchGroup(key, Number(event.target.value))} />
              </label>
            ))}
          </div>
        ) : null}
        <p className="mt-2 text-sm text-muted">
          {loadout.armor ? `總 AP ${loadout.armor.ap}，每組上限 ${armorGroupCap(loadout.armor.ap)}，耐久 ${loadout.armor.durability}。${armorCheck?.ok ? "沒有超額。" : armorCheck?.reason}` : "沒有穿甲。"}
          穿著中的護甲不佔背包。耐久 0 只是失效，不會刪掉，負擔留到脫下。
        </p>
        <p className="mt-1 text-xs text-muted">
          {ARMOR_TABLE.map((row) => `AP${row.ap} ${row.price} ${row.legality}`).join(" · ")}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">盾牌 V7</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(SHIELDS) as HeldShield["size"][]).map((size) => (
            <button key={size} type="button" className={loadout.shield?.size === size ? "rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" : "rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm"} onClick={() => setLoadout({ ...loadout, shield: { size, durability: SHIELDS[size].durability, equipped: true, ownership: "personal", hold: "unset", carry: "unset", use: "unset" } })}>
              {size === "small" ? "小盾" : size === "medium" ? "中盾" : "大盾"} {SHIELDS[size].price}
            </button>
          ))}
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => loadout.shield && setLoadout({ ...loadout, shield: { ...loadout.shield, equipped: !loadout.shield.equipped } })}>
            {loadout.shield?.equipped ? "改為背負" : "持盾"}
          </button>
        </div>
        <p className="mt-2 text-sm text-muted">
          普通盾不套品質耐久表。持盾才有 Temp；背負不擋、也不扣屬性。Block、盾擊和保護隊友這批不做。手上共佔 {handsUsed(loadout)} 手。
        </p>
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">耐久與維修</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-sm">
            恢復點
            <input className="ml-2 w-16 rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1" type="number" min={1} value={restore} onChange={(event) => setRestore(Math.max(1, Number(event.target.value) || 1))} />
          </label>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => {
            if (!held || !heldTemplate) return;
            const max = qualityMaxDurability(held.quality) ?? held.durability;
            const next = applyDurability(held.durability, max, -1);
            setLoadout({ ...loadout, hands: [{ ...held, durability: next.current }] });
            setNotice(next.current === 0 ? "耐久到 0，武器失效，但還在物品欄。" : "只是手動改耐久。攻擊自動扣耐久留到下一批。");
          }}>
            武器 −1
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" onClick={() => {
            if (!held || !heldTemplate) return;
            const max = qualityMaxDurability(held.quality) ?? held.durability;
            const next = applyDurability(held.durability, max, restore);
            setLoadout({ ...loadout, hands: [{ ...held, durability: next.current }] });
            setNotice(`武器維修用普通原價。這次 ${repairWeapon}。品質不另加傷害或破甲。`);
          }}>
            修武器 {repairWeapon ?? "—"}
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] bg-fg px-3 py-2 text-sm text-bg" onClick={() => {
            if (!loadout.shield) return;
            const max = SHIELDS[loadout.shield.size].durability;
            const next = applyDurability(loadout.shield.durability, max, restore);
            setLoadout({ ...loadout, shield: { ...loadout.shield, durability: next.current } });
            setNotice(`盾牌維修 ${repairShield}，不足 1 就進位。`);
          }}>
            修盾 {repairShield ?? "—"}
          </button>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl">背包與合法性</h2>
        <p className="mt-2 text-sm">已用 {bag.used}／{bag.max} Slot。{bag.blocked.length ? `未確認尺寸：${bag.blocked.join("、")}` : "沒有未確認尺寸被塞進去。"}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => {
            const item = { id: `pack-${loadout.pack.length}`, name: "備用單手武器", slots: KNOWN_SLOTS.備用單手武器 ?? null, ownership: "personal" as const };
            const check = canPack(loadout, item);
            setNotice(check.ok ? "備用單手武器佔 1 Slot。手上的武器不算。" : check.reason);
            if (check.ok) setLoadout({ ...loadout, pack: [...loadout.pack, item] });
          }}>
            放入備用單手武器
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => {
            const item = { id: "unknown", name: "未列尺寸的物品", slots: null, ownership: "personal" as const };
            const check = canPack(loadout, item);
            setNotice(check.reason);
          }}>
            試放未知尺寸
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => setNotice(claimIssued(loadout.armor?.ownership ?? "personal").reason || "私人裝備可以自己留著。")}>
            試著把配發裝備轉私有
          </button>
          <button type="button" className="rounded-[var(--radius-sm)] border border-border px-3 py-2 text-sm" onClick={() => {
            if (!loadout.armor) return;
            setLoadout({ ...loadout, armor: { ...loadout.armor, ownership: "issued", hold: "allowed", carry: "denied", use: "allowed" } });
            setNotice("持有、攜帶、使用分開記。這裡不判定非法後果。配發裝備仍屬組織。");
          }}>
            標成組織配發
          </button>
        </div>
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {(Object.keys(LEGALITY_TEXT) as Array<keyof typeof LEGALITY_TEXT>).map((key) => (
            <li key={key}>{key} {LEGALITY_TEXT[key]}</li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">彈藥補給費仍是待定，不作成正式售價：{AMMO_SUPPLY_UNCONFIRMED.map((row) => `${row.name} ${row.fee}`).join("、")}。</p>
      </section>

      <p className="mt-6 text-sm">
        <Link to="/dev/hp-migrate" className="underline">HP 遷移預覽</Link>
        <span className="mx-2 text-muted">·</span>
        <Link to="/dev/combat" className="underline">戰鬥結算預覽</Link>
      </p>
    </div>
  );
}

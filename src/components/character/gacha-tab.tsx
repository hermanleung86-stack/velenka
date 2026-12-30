import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { drawCharacterGachaFn, redeemCouponFn, type GachaPrize } from "@/lib/sheet/admin-desks";
import { couponPriceFor } from "@/lib/gacha-coupon";
import { listWardrobeFn, wardrobePath } from "@/lib/sheet/wardrobe";
import { getAccountFn, ownerLooksFn } from "@/lib/sheet/account";
import { THEMES } from "@/lib/theme";
import { DRESS_FX } from "@/components/dress-fx";
import type { Character } from "@/lib/sheet/types";
import { GachaAnimationPicker, GachaStage, gachaRevealDelay, pickGachaAnim, characterSeriesText, seriesGachaAnim, type GachaAnimId, type GachaAnimMode } from "@/components/gacha-animation";

export function GachaTab({ character }: { character: Character }) {
  const queryClient = useQueryClient();
  const [pool, setPool] = useState<"all" | "wardrobe" | "theme" | "fx">("all");
  const [phase, setPhase] = useState<"idle" | "shaking" | "revealed">("idle");
  const [animMode, setAnimMode] = useState<GachaAnimMode>("series");
  const [anim, setAnim] = useState<GachaAnimId>(() => seriesGachaAnim(characterSeriesText(character))?.anim ?? "capsule");
  const [prize, setPrize] = useState<GachaPrize | null>(null);
  const [draws, setDraws] = useState<number | null>(null);
  const [coupons, setCoupons] = useState<number | null>(null);
  const [redeemTab, setRedeemTab] = useState<"wardrobe" | "theme" | "fx">("wardrobe");
  const [redeemPicked, setRedeemPicked] = useState<{ id: string; label: string } | null>(null);
  const wardrobe = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn() });
  const ownerBag = useQuery({ queryKey: ["owner-looks", character.tabId], queryFn: () => ownerLooksFn({ data: { id: character.tabId } }) });
  const account = useQuery({ queryKey: ["account"], queryFn: () => getAccountFn() });
  const couponBalance = coupons ?? ((account.data?.ledger.coupons ?? 0) + Math.max(0, Math.round(Number(character.downtime?.couponBalance) || 0)) + Math.max(0, Math.round(Number(character.downtime?.choiceTokens) || 0)) * 100);
  const redeem = useMutation({
    mutationFn: () => redeemCouponFn({ data: { tabId: character.tabId, prizeId: redeemPicked!.id, label: redeemPicked!.label } }),
    onSuccess: (result) => {
      setCoupons(result.couponsLeft); setRedeemPicked(null);
      toast.success("已兌換，全隊解鎖");
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      void queryClient.invalidateQueries({ queryKey: ["owner-looks", character.tabId] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "兌換不到"),
  });
  const drawsLeft = draws ?? Math.max(0, Math.round(Number(character.downtime?.gachaDraws) || 0));
  const draw = useMutation({
    mutationFn: () => drawCharacterGachaFn({ data: { tabId: character.tabId, pool } }),
    onSuccess: (result) => {
      window.setTimeout(() => { setPrize(result.prize); setPhase("revealed"); setDraws(result.drawsLeft); setCoupons(result.couponsLeft); }, gachaRevealDelay(result.prize.rarity));
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      void queryClient.invalidateQueries({ queryKey: ["owner-looks", character.tabId] });
    },
    onError: (error) => { setPhase("idle"); toast.error(error instanceof Error ? error.message : "抽不到"); },
  });
  return (
    <section className="stagger-in space-y-3 px-4 pt-4">
      <div className="grid grid-cols-2 gap-2">
        <article className="slip px-3 py-2.5"><p className="kicker">抽獎次數</p><p className="mt-1 font-serif text-2xl tabular-nums">{drawsLeft}</p></article>
        <article className="slip px-3 py-2.5"><p className="kicker">優惠券（賬號）</p><p className="mt-1 font-serif text-2xl tabular-nums">${couponBalance}</p></article>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {([["all", "全部"], ["wardrobe", "更衣室"], ["theme", "Theme"], ["fx", "特效"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={pool === id} disabled={phase === "shaking"}
            className={`h-9 shrink-0 rounded-full px-3 text-sm disabled:opacity-40 ${pool === id ? "bg-fg text-bg" : "bg-elevated"}`}
            onClick={() => setPool(id)}>{label}</button>
        ))}
      </div>
      <GachaAnimationPicker mode={animMode} seriesText={characterSeriesText(character)} onChange={(mode) => { setAnimMode(mode); setAnim((prev) => pickGachaAnim(mode, prev, characterSeriesText(character))); }} disabled={phase === "shaking"} />
      <GachaStage variant={anim} phase={phase} rarity={prize?.rarity}>
        {prize ? (<>
          <span className="gacha-rays" aria-hidden />
          <span className="gacha-rarity">{prize.rarity}</span>
          {prize.src ? <img src={prize.src} alt="" /> : prize.swatch.length ? (
            <span className="gacha-swatch" style={{ background: `linear-gradient(135deg, ${prize.swatch[0]} 0 55%, ${prize.swatch[1]} 55% 82%, ${prize.swatch[2]} 82%)` }} />
          ) : <span className="gacha-fx-mark">✦</span>}
          <strong>{prize.label}</strong>
          <span className="relative z-[1] text-xs opacity-80">全隊解鎖</span>
        </>) : null}
      </GachaStage>
      <button type="button" disabled={phase === "shaking" || draw.isPending || drawsLeft < 1}
        className="h-12 w-full rounded-[var(--radius-sm)] bg-fg font-serif text-base text-bg disabled:opacity-40"
        onClick={() => { setAnim((prev) => pickGachaAnim(animMode, prev, characterSeriesText(character))); setPrize(null); setPhase("shaking"); draw.mutate(); }}>
        {phase === "shaking" ? "抽獎中…" : drawsLeft < 1 ? "沒有抽獎次數" : phase === "revealed" ? "再抽" : "抽獎"}
      </button>
      {couponBalance > 0 ? (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="font-serif text-base">優惠券兌換</p>
          <div className="flex flex-wrap gap-1.5">
            {([["wardrobe", "更衣室"], ["theme", "Theme"], ["fx", "特效"]] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={redeemTab === id}
                className={`h-9 shrink-0 rounded-full px-3 text-sm ${redeemTab === id ? "bg-fg text-bg" : "bg-elevated"}`}
                onClick={() => setRedeemTab(id)}>{label}</button>
            ))}
          </div>
          {redeemTab === "wardrobe" ? (
            <ul className="grid max-h-72 grid-cols-4 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-5 lg:grid-cols-10">
              {(wardrobe.data ?? []).filter((row) => row.listed && row.ready && row.kind !== "背景" && row.unlock === "扭蛋").map((row) => {
                const label = `${row.kind} · ${row.name}`; const on = redeemPicked?.id === row.id; const price = couponPriceFor(row.id); const owned = (ownerBag.data?.looks ?? []).includes(row.id); const afford = !owned && couponBalance >= price.price;
                return (
                  <li key={row.id}>
                    <button type="button" aria-pressed={on} disabled={!afford} className={`w-full overflow-hidden rounded-[var(--radius-sm)] border text-left disabled:opacity-40 ${on ? "border-fg ring-2 ring-fg/40" : "border-border"}`}
                      onClick={() => setRedeemPicked({ id: row.id, label })}>
                      <span className="relative block aspect-[3/4] bg-elevated">
                        <img src={row.src || wardrobePath(row.id, true, row.updatedAt)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                      </span>
                      <span className="block truncate px-1 pt-1 text-[11px]">{row.name}</span><span className="block px-1 pb-1 text-[11px] tabular-nums opacity-80">{price.rarity} · ${price.price}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : redeemTab === "theme" ? (
            <div className="flex flex-wrap gap-1.5">
              {THEMES.filter((item) => item.id !== "ink").map((item) => {
                const id = `theme:${item.id}`; const label = `Theme · ${item.label}`; const on = redeemPicked?.id === id; const price = couponPriceFor(id);
                return <button key={id} type="button" aria-pressed={on} disabled={couponBalance < price.price || (ownerBag.data?.looks ?? []).includes(id)} className={`h-9 rounded-[var(--radius-sm)] px-3 text-sm disabled:opacity-40 ${on ? "bg-fg text-bg" : "bg-elevated"}`} onClick={() => setRedeemPicked({ id, label })}>{item.label} · {price.rarity} ${price.price}</button>;
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {DRESS_FX.map((item) => {
                const id = `fx:${item.id}`; const label = `特效 · ${item.label}`; const on = redeemPicked?.id === id; const price = couponPriceFor(id);
                return <button key={id} type="button" aria-pressed={on} disabled={couponBalance < price.price || (ownerBag.data?.looks ?? []).includes(id)} className={`h-9 rounded-[var(--radius-sm)] px-3 text-sm disabled:opacity-40 ${on ? "bg-fg text-bg" : "bg-elevated"}`} onClick={() => setRedeemPicked({ id, label })}>{item.label} · {price.rarity} ${price.price}</button>;
              })}
            </div>
          )}
          <button type="button" disabled={!redeemPicked || redeem.isPending || couponBalance < couponPriceFor(redeemPicked.id).price}
            className="h-11 w-full rounded-[var(--radius-sm)] bg-fg font-serif text-base text-bg disabled:opacity-40"
            onClick={() => redeem.mutate()}>
            {redeem.isPending ? "兌換中…" : redeemPicked ? `用 $${couponPriceFor(redeemPicked.id).price} 優惠券換 ${redeemPicked.label}` : "揀一樣兌換"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

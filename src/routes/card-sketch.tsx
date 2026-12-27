import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/card-sketch")({
  component: CardSketch,
});

const NAV = ["概況", "術式", "裝備", "特性", "關係", "經歷"];

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-[#d7b56a]/70 bg-[#10151f]/90 px-3 py-3">
      <h2 className="mb-2 text-xs tracking-[0.18em] text-[#d7b56a]">{title}</h2>
      {children}
    </section>
  );
}

function Meter({ label, value, width, color }: { label: string; value: string; width: string; color: string }) {
  return (
    <div className="grid grid-cols-[3.2rem_1fr_auto] items-center gap-2 text-xs">
      <span>{label}</span>
      <span className="h-1.5 overflow-hidden rounded-full bg-[#1c2230]">
        <span className="block h-full rounded-full" style={{ width, background: color }} />
      </span>
      <span className="tabular-nums text-[#a39886]">{value}</span>
    </div>
  );
}

function CardSketch() {
  return (
    <main className="min-h-full bg-[#070910] text-[#f4ecdf]">
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-3 pb-4 pt-3">
        <p className="text-xs text-[#d7b56a]">示意圖。還沒套上正式角色卡，數字是體術 4 的例子。</p>
        <header className="mt-3 flex items-center gap-2">
          <span className="grid size-8 place-items-center border border-[#d7b56a] text-sm text-[#d7b56a]">✧</span>
          <div className="leading-tight">
            <p className="font-serif text-sm tracking-[0.2em]">VELENKA</p>
            <p className="text-[11px] tracking-[0.14em] text-[#a39886]">術士學院</p>
          </div>
          <Link to="/roster" className="ml-auto text-xs text-[#a39886] underline">回主頁</Link>
        </header>
        <div className="mt-3 grid grid-cols-[8.5rem_1fr] gap-2">
          <div className="h-44 overflow-hidden border border-[#d7b56a]/70 bg-[#121826]">
            <img src="/shots/academy-portrait.jpg" alt="" className="size-full object-cover object-top" />
          </div>
          <Frame title="身份">
            <h1 className="font-serif text-2xl leading-none">秦澤言</h1>
            <p className="mt-1 text-xs text-[#a39886]">術士學生</p>
            <dl className="mt-2 space-y-1 text-xs">
              <div className="flex justify-between gap-2 border-t border-[#d7b56a]/25 pt-1"><dt className="text-[#7d7468]">職業</dt><dd>術士學生</dd></div>
              <div className="flex justify-between gap-2 border-t border-[#d7b56a]/25 pt-1"><dt className="text-[#7d7468]">所屬</dt><dd>術士學院</dd></div>
              <div className="flex justify-between gap-2 border-t border-[#d7b56a]/25 pt-1"><dt className="text-[#7d7468]">出身</dt><dd>學院</dd></div>
              <div className="flex justify-between gap-2 border-t border-[#d7b56a]/25 pt-1"><dt className="text-[#7d7468]">立場</dt><dd>在學</dd></div>
            </dl>
          </Frame>
        </div>
        <div className="mt-3">
          <Frame title="當前狀態">
            <div className="space-y-2">
              <Meter label="生命" value="10/10" width="100%" color="linear-gradient(90deg,#8d6a32,#e6c98a)" />
              <Meter label="壓力" value="2/5" width="40%" color="linear-gradient(90deg,#6d3034,#e08980)" />
              <Meter label="能量" value="6/6" width="100%" color="linear-gradient(90deg,#4c3d86,#b7a6f0)" />
              <Meter label="知識點" value="1/2" width="50%" color="linear-gradient(90deg,#35506e,#b7d0ea)" />
            </div>
          </Frame>
        </div>
        <div className="mt-3">
          <Frame title="身體">
            <div className="grid grid-cols-[1fr_7.5rem_1fr] items-center">
              <div className="space-y-5 text-center text-xs text-[#a39886]">
                <p>頭<b className="mt-0.5 block font-serif text-base text-[#f4ecdf]">3/3</b></p>
                <p>左手<b className="mt-0.5 block font-serif text-base text-[#f4ecdf]">4/4</b></p>
                <p>左腳<b className="mt-0.5 block font-serif text-base text-[#f4ecdf]">5/5</b></p>
              </div>
              <svg viewBox="0 0 80 140" className="h-40 w-full" fill="none" stroke="#d7b56a" strokeWidth="1.2">
                <circle cx="40" cy="16" r="10" />
                <path d="M40 26 v28 M24 40 h32 M22 64 l18-6 18 6 M40 54 v28 M40 82 l-14 36 M40 82 l14 36" />
              </svg>
              <div className="space-y-5 text-center text-xs text-[#a39886]">
                <p>軀幹<b className="mt-0.5 block font-serif text-base text-[#f4ecdf]">6/6</b></p>
                <p>右手<b className="mt-0.5 block font-serif text-base text-[#f4ecdf]">4/4</b></p>
                <p>右腳<b className="mt-0.5 block font-serif text-base text-[#f4ecdf]">5/5</b></p>
              </div>
            </div>
          </Frame>
        </div>
        <nav className="mt-auto grid grid-cols-6 border-t border-[#d7b56a]/50 pt-1">
          {NAV.map((label, index) => (
            <span key={label} className={index === 0 ? "bg-gradient-to-b from-[#f0d48a] to-[#c6a15b] py-2 text-center text-[11px] text-[#1a140c]" : "py-2 text-center text-[11px] text-[#a39886]"}>
              {label}
            </span>
          ))}
        </nav>
      </div>
    </main>
  );
}

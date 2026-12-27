import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/shots")({
  component: ShotReview,
});

const SHOTS = [
  ["概況", "/shots/overview.png"],
  ["能力", "/shots/stats.png"],
  ["裝備", "/shots/gear.png"],
  ["術式", "/shots/magic.png"],
  ["特性", "/shots/traits.png"],
  ["關係", "/shots/bonds.png"],
  ["經歷", "/shots/journal.png"],
] as const;

function ShotReview() {
  return (
    <main className="mx-auto max-w-lg px-3 pb-16 pt-3">
      <p className="text-sm text-muted">涅墨西斯現在的角色卡。手機預覽可直接看，不用靠對話裡的圖。</p>
      <Link to="/roster" className="mt-2 inline-block text-sm underline">
        回主頁
      </Link>
      <div className="mt-4 space-y-8">
        {SHOTS.map(([label, src]) => (
          <figure key={label}>
            <figcaption className="mb-2 font-serif text-lg">{label}</figcaption>
            <img src={src} alt={`${label}分頁`} className="w-full rounded-[var(--radius-sm)] border border-border" />
          </figure>
        ))}
      </div>
    </main>
  );
}

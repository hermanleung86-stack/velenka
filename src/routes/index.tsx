import { createFileRoute, redirect } from "@tanstack/react-router";

const OFFICIAL = "https://velenka.xyz/home";

function officialHost(hostname: string) {
  const name = hostname.toLowerCase();
  return name === "velenka.xyz" || name === "www.velenka.xyz";
}

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    if (officialHost(window.location.hostname)) throw redirect({ href: OFFICIAL });
  },
  component: Entrance,
});

function Entrance() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="kicker">VELENKA</p>
      <h1 className="mt-2 font-serif text-3xl leading-tight">1K 畫質對比</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
        同一張 Amy、同一句提示，只把上衣改成學院制服。medium 20.2 秒，low 6.0 秒。
      </p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <figure className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-[#00b140]">
          <img src="/quality-compare/reference.jpg" alt="原圖" className="block w-full" />
          <figcaption className="bg-bg px-3 py-2 text-sm">原圖</figcaption>
        </figure>
        <figure className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-[#00b140]">
          <img src="/quality-compare/medium.png" alt="medium" className="block w-full" />
          <figcaption className="bg-bg px-3 py-2 text-sm">medium · 20.2 秒</figcaption>
        </figure>
        <figure className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-[#00b140]">
          <img src="/quality-compare/low.png" alt="low" className="block w-full" />
          <figcaption className="bg-bg px-3 py-2 text-sm">low · 6.0 秒</figcaption>
        </figure>
      </div>
      <p className="mt-6 text-sm text-muted">
        正式站首頁仍會去官網。
        <a className="ml-2 underline" href={OFFICIAL}>
          前往官網
        </a>
      </p>
    </main>
  );
}

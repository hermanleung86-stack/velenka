import { createFileRoute, redirect } from "@tanstack/react-router";

const OFFICIAL = "https://velenka.xyz/home";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ href: OFFICIAL });
  },
  component: Entrance,
});

function Entrance() {
  return (
    <main className="grid min-h-[70dvh] place-items-center px-6 py-16 text-center">
      <div className="max-w-sm">
        <p className="kicker">VELENKA</p>
        <h1 className="mt-2 font-serif text-4xl leading-tight">瓦倫卡</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">網站入口已改去官網。</p>
        <a
          href={OFFICIAL}
          className="mt-6 inline-flex h-11 items-center justify-center rounded-[var(--radius-lg)] bg-accent px-5 text-sm text-accent-fg"
        >
          前往官網
        </a>
      </div>
    </main>
  );
}

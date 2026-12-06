import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { lineupPortrait } from "@/lib/stage-lineup";
import { isStageFigure, nameStyleOf, readStage, subscribeStage, type StageBurst, type StageFx, type StageScene } from "@/lib/stage-scene";

export const Route = createFileRoute("/stage")({
  component: StageScreen,
});

function StageScreen() {
  const [scene, setScene] = useState<StageScene>(() => readStage());
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeStage(setScene), []);

  useEffect(() => {
    if (window.name !== "velenka-stage") return;
    const kick = () => {
      if (document.fullscreenElement) return;
      void document.documentElement.requestFullscreen().catch(() => {});
    };
    kick();
    window.addEventListener("pointerdown", kick);
    return () => window.removeEventListener("pointerdown", kick);
  }, []);

  useEffect(() => {
    if (scene.burst?.key !== "quake" || !grid.current) return;
    grid.current.animate(
      [
        { transform: "translate(0,0) rotate(0deg)" },
        { transform: "translate(-18px, 6px) rotate(-0.6deg)", offset: 0.12 },
        { transform: "translate(22px, -8px) rotate(0.7deg)", offset: 0.28 },
        { transform: "translate(-14px, 10px) rotate(-0.4deg)", offset: 0.44 },
        { transform: "translate(16px, -4px) rotate(0.5deg)", offset: 0.62 },
        { transform: "translate(-8px, 5px) rotate(-0.2deg)", offset: 0.78 },
        { transform: "translate(0,0) rotate(0deg)" },
      ],
      { duration: 2400, easing: "ease-in-out" },
    );
  }, [scene.burst?.token, scene.burst?.key]);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-black">
      <StageStyle />
      <div className="absolute inset-0">
        {scene.background ? (
          <img src={scene.background} alt="" className="size-full object-cover" draggable={false} />
        ) : (
          <div className="size-full bg-[#12100e]" />
        )}
      </div>
      <div
        ref={grid}
        className={
          scene.giant
            ? scene.cast === 1
              ? "absolute top-[18%] right-0 bottom-[5vh] left-0 flex justify-center"
              : scene.cast === 2
                ? "absolute top-[18%] right-0 bottom-[5vh] left-0 grid grid-cols-2"
                : scene.cast === 3
                  ? "absolute top-[18%] right-0 bottom-[5vh] left-0 grid grid-cols-3"
                  : "absolute top-[18%] right-0 bottom-[5vh] left-0 grid grid-cols-4"
            : scene.cast === 1
              ? "absolute inset-0 flex justify-center"
              : scene.cast === 2
                ? "absolute inset-0 grid grid-cols-2 px-[8vw]"
                : scene.cast === 3
                  ? "absolute inset-0 grid grid-cols-3"
                  : "absolute inset-0 grid grid-cols-4"
        }
      >
        {scene.figures.slice(0, scene.cast).map((src, index) => {
          const shatter = scene.burst?.key === "crack" && scene.burst.slot === index;
          return (
            <section
              key={index}
              className={
                scene.giant
                  ? `relative flex h-full min-w-0 flex-col items-center overflow-hidden ${scene.cast === 1 ? "w-[70%]" : "w-full"} ${scene.characterBox ? "border border-white/80 bg-black/30" : ""}`
                  : `relative flex min-w-0 flex-col items-center justify-end overflow-hidden px-2 pb-[14vh] ${scene.cast === 1 ? "w-[42%]" : "w-full"} ${scene.characterBox ? "border border-white/80 bg-black/30" : ""}`
              }
            >
              {src && isStageFigure(src) ? (
                <>
                  <Portrait src={src} giant={scene.giant} shatter={shatter ? scene.burst!.token : 0} />
                  {scene.showNames && scene.names[index] ? (
                    <p
                      className={
                        scene.giant
                          ? "stage-name absolute bottom-3 max-w-full truncate px-2 text-center text-4xl leading-none text-white"
                          : "stage-name mt-2 max-w-full truncate px-2 text-center text-4xl leading-none text-white"
                      }
                      style={{ fontFamily: nameStyleOf(scene.nameFont).family }}
                    >
                      {scene.names[index]}
                    </p>
                  ) : scene.giant ? null : (
                    <span className="mt-2 h-9" />
                  )}
                </>
              ) : null}
            </section>
          );
        })}
      </div>
      <StageFxLayer fx={scene.fx} burst={scene.burst} />
    </main>
  );
}

function Portrait({ src, shatter, giant }: { src: string; shatter: number; giant: boolean }) {
  const [url, setUrl] = useState("");
  const [breaking, setBreaking] = useState(0);
  useEffect(() => {
    let stop = false;
    void lineupPortrait(src).then((next) => {
      if (!stop) setUrl(next);
    });
    return () => {
      stop = true;
    };
  }, [src]);
  useEffect(() => {
    if (!shatter) return;
    setBreaking(shatter);
    const timer = window.setTimeout(() => setBreaking(0), 1700);
    return () => window.clearTimeout(timer);
  }, [shatter]);
  if (!url) return <div className={giant ? "min-h-0 w-full flex-1" : "mb-2 h-[68%] w-full"} />;
  if (breaking) return <GlassBreak key={breaking} src={url} giant={giant} />;
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      className={giant ? "h-full w-full object-contain object-bottom" : "mb-2 h-[68%] w-full object-contain object-bottom"}
    />
  );
}

const SHARDS = [
  { clip: "polygon(8% 4%, 46% 0, 38% 42%, 6% 34%)", x: -34, y: 18, r: -28 },
  { clip: "polygon(46% 0, 92% 6%, 78% 38%, 38% 42%)", x: 30, y: 8, r: 22 },
  { clip: "polygon(6% 34%, 38% 42%, 44% 78%, 4% 70%)", x: -22, y: 46, r: 14 },
  { clip: "polygon(38% 42%, 78% 38%, 96% 72%, 44% 78%)", x: 36, y: 40, r: -18 },
  { clip: "polygon(4% 70%, 44% 78%, 36% 100%, 0 96%)", x: -16, y: 70, r: 10 },
  { clip: "polygon(44% 78%, 96% 72%, 100% 100%, 36% 100%)", x: 28, y: 78, r: -12 },
];

function GlassBreak({ src, giant }: { src: string; giant: boolean }) {
  return (
    <div className={giant ? "relative min-h-0 w-full flex-1" : "relative mb-2 h-[68%] w-full"}>
      {SHARDS.map((shard, index) => (
        <span
          key={index}
          className="absolute inset-0 bg-contain bg-bottom bg-no-repeat"
          style={{
            backgroundImage: `url("${src}")`,
            clipPath: shard.clip,
            animation: `stage-shard 1.7s ease-in forwards`,
            ["--sx" as string]: `${shard.x}vw`,
            ["--sy" as string]: `${shard.y}vh`,
            ["--sr" as string]: `${shard.r}deg`,
            animationDelay: `${index * 0.03}s`,
          }}
        />
      ))}
    </div>
  );
}

function StageStyle() {
  return (
    <style>{`
      @keyframes stage-fall { from { transform: translateY(-14vh); } to { transform: translateY(110vh); } }
      @keyframes stage-drift { from { transform: translateX(-8vw); } to { transform: translateX(8vw); } }
      @keyframes stage-breath { 0%, 100% { opacity: 0.35; } 50% { opacity: 0.62; } }
      @keyframes stage-alarm { 0%, 49% { background: rgba(180, 0, 0, 0.28); } 50%, 100% { background: rgba(0, 40, 180, 0.28); } }
      @keyframes stage-shard { to { transform: translate(var(--sx), var(--sy)) rotate(var(--sr)); opacity: 0; } }
      @keyframes stage-quake {
        0%, 100% { transform: translate(0, 0) rotate(0); }
        12% { transform: translate(-18px, 6px) rotate(-0.6deg); }
        28% { transform: translate(22px, -8px) rotate(0.7deg); }
        44% { transform: translate(-14px, 10px) rotate(-0.4deg); }
        62% { transform: translate(16px, -4px) rotate(0.5deg); }
        78% { transform: translate(-8px, 5px) rotate(-0.2deg); }
      }
      @keyframes stage-bolt {
        0% { opacity: 0; }
        8% { opacity: 1; }
        16% { opacity: 0.2; }
        24% { opacity: 1; }
        70% { opacity: 1; }
        100% { opacity: 0; }
      }
      @keyframes stage-flashbang {
        0% { opacity: 0; }
        6% { opacity: 1; }
        100% { opacity: 0; }
      }
      @keyframes stage-dust { from { transform: translateY(8vh); opacity: 0; } 20% { opacity: 0.7; } to { transform: translateY(-10vh); opacity: 0; } }
      .stage-quake { animation: stage-quake 2.4s ease-in-out 1; }
      .stage-name {
        -webkit-text-stroke: 7px #000;
        paint-order: stroke fill;
        text-shadow: 0 0 2px #000;
      }
    `}</style>
  );
}

function StageFxLayer({ fx, burst }: { fx?: StageFx; burst?: StageBurst }) {
  const loops = fx && Object.values(fx).some(Boolean);
  if (!loops && !burst) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {fx?.rain
        ? Array.from({ length: 48 }, (_, i) => (
            <span
              key={`rain-${i}`}
              className="absolute top-0 w-px bg-white/50"
              style={{
                left: `${(i * 17) % 100}%`,
                height: `${12 + (i % 5) * 6}px`,
                animation: `stage-fall ${0.7 + (i % 4) * 0.15}s linear ${(i % 8) * 0.12}s infinite`,
              }}
            />
          ))
        : null}
      {fx?.snow
        ? Array.from({ length: 36 }, (_, i) => (
            <span
              key={`snow-${i}`}
              className="absolute top-0 size-1.5 rounded-full bg-white/80"
              style={{
                left: `${(i * 23) % 100}%`,
                animation: `stage-fall ${2.4 + (i % 5) * 0.4}s linear ${(i % 7) * 0.2}s infinite`,
              }}
            />
          ))
        : null}
      {fx?.hurt ? <div className="absolute inset-0 bg-[radial-gradient(circle,transparent_42%,rgba(120,0,0,0.55)_100%)]" /> : null}
      {fx?.breath ? <div className="absolute inset-0 bg-white" style={{ animation: "stage-breath 4.8s ease-in-out infinite" }} /> : null}
      {fx?.fog ? (
        <>
          <div className="absolute inset-0 bg-[#c5ccd4]/45" />
          <div className="absolute inset-x-[-20%] inset-y-0 bg-gradient-to-r from-white/10 via-white/55 to-white/10" style={{ animation: "stage-drift 9s ease-in-out infinite alternate" }} />
          <div className="absolute inset-x-[-12%] bottom-[-8%] h-[78%] bg-gradient-to-t from-white/80 via-white/35 to-transparent" style={{ animation: "stage-breath 5.5s ease-in-out infinite" }} />
        </>
      ) : null}
      {fx?.spot ? <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_18%,rgba(0,0,0,0.72)_62%)]" /> : null}
      {fx?.alarm ? <div className="absolute inset-0" style={{ animation: "stage-alarm 0.6s steps(2) infinite" }} /> : null}
      {fx?.blood ? <BloodVeil /> : null}
      {burst?.key === "bolt" ? <Lightning key={burst.token} /> : null}
      {burst?.key === "flash" ? <div key={burst.token} className="absolute inset-0 bg-white" style={{ animation: "stage-flashbang 1.8s ease-out 1" }} /> : null}
      {burst?.key === "quake"
        ? Array.from({ length: 18 }, (_, i) => (
            <span
              key={`${burst.token}-dust-${i}`}
              className="absolute bottom-0 size-2 rounded-full bg-[#c2b6a2]/80"
              style={{
                left: `${(i * 19) % 100}%`,
                animation: `stage-dust ${1.4 + (i % 4) * 0.25}s ease-out ${(i % 6) * 0.08}s 1`,
              }}
            />
          ))
        : null}
    </div>
  );
}

function BloodVeil() {
  return (
    <>
      <div className="absolute inset-x-0 top-0 h-[46%] bg-gradient-to-b from-[#6e0010]/80 via-[#9a1020]/45 to-transparent" />
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          className="absolute top-0 w-[3px] rounded-b-full bg-[#8d0014]/80"
          style={{
            left: `${4 + i * 7}%`,
            height: `${18 + (i % 5) * 10}vh`,
            animation: `stage-fall ${2.2 + (i % 4) * 0.45}s linear ${(i % 7) * 0.2}s infinite`,
          }}
        />
      ))}
    </>
  );
}

function Lightning() {
  return (
    <div className="absolute inset-0" style={{ animation: "stage-bolt 0.85s linear 1" }}>
      <div className="absolute inset-0 bg-white/70" />
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M58 0 L49 22 L61 24 L42 52 L57 50 L34 100" fill="none" stroke="#f4f7ff" strokeWidth="2.4" />
        <path d="M58 0 L49 22 L61 24 L42 52 L57 50 L34 100" fill="none" stroke="#7ea2ff" strokeWidth="6" opacity="0.85" />
        <path d="M49 22 L33 30" fill="none" stroke="#f4f7ff" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

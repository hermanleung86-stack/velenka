import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Minus, Music2, Plus, Sparkles, X } from "lucide-react";
import type { BodyPartId, BodyParts, Resource } from "@/lib/sheet/types";
import { HP_FIGURES, DOLL_DANCES, figureListed, type FigureSpec } from "@/lib/sheet/figures";
import { listWardrobeFn, unlockKind, wardrobePath, type WardrobeCard } from "@/lib/sheet/wardrobe";
import { hexOfLook, sampleItemColor, stripLookColor } from "@/lib/sheet/look-color";
import { GmLine } from "@/components/gm-line";
import { PART_IDS, PART_LABEL, alignParts, alignToCaps, markForPart, normalizeMarks, partMaxes, sumParts, type PartMarks } from "@/lib/sheet/vitals";

export { HP_FIGURES };

export const FIGURE_FACES = ["平靜", "微笑", "冷臉", "生氣", "驚訝", "傷心", "痛苦", "慌張", "得意", "疲憊"] as const;

const FACE_POOL = [0, 1, 2, 3, 4, 6, 8, 9];

const TRAIT_FACE: [string, number][] = [
  ["陰晴", 4],
  ["猜疑", 2],
  ["多疑", 2],
  ["陰沉", 2],
  ["消極", 9],
  ["宿命", 9],
  ["客觀", 0],
  ["純真", 1],
  ["大愛", 1],
  ["感恩", 1],
  ["傷痛", 6],
  ["八卦", 4],
  ["家規", 2],
  ["正義", 0],
  ["公平", 0],
  ["表裏", 1],
  ["表裡", 1],
  ["親和", 1],
  ["自私", 8],
  ["熱度", 8],
  ["易怒", 3],
  ["急躁", 3],
  ["暴躁", 3],
  ["熱情", 1],
  ["熱心", 1],
  ["野心", 8],
  ["低能", 4],
  ["無知", 4],
  ["毒舌", 2],
  ["警覺", 4],
  ["計算", 2],
  ["賭", 8],
  ["面子", 8],
  ["敏感", 6],
  ["內向", 0],
  ["内向", 0],
  ["隨和", 1],
  ["隨性", 1],
  ["拖拉", 9],
  ["懶", 9],
  ["沉穩", 0],
  ["淡薄", 2],
  ["冷淡", 2],
  ["麻木", 2],
  ["效率", 2],
  ["賴皮", 1],
  ["迴避", 0],
  ["回避", 0],
  ["耐心", 0],
  ["溫柔", 1],
  ["正直", 0],
  ["勤奮", 0],
  ["幽默", 1],
  ["謹慎", 2],
  ["慷慨", 1],
  ["心軟", 1],
  ["好奇", 4],
  ["驕傲", 8],
  ["勇敢", 8],
  ["忠誠", 0],
  ["開朗", 1],
  ["謙虛", 0],
  ["體貼", 1],
  ["果斷", 2],
  ["樂觀", 1],
  ["可靠", 0],
  ["傲慢", 8],
  ["嚴肅", 2],
  ["衝動", 3],
  ["固執", 3],
  ["圓滑", 1],
  ["害羞", 0],
  ["張揚", 8],
  ["貪婪", 8],
  ["殘忍", 2],
  ["記仇", 3],
  ["健忘", 4],
  ["刻薄", 2],
  ["虛偽", 1],
];

function faceForTrait(text: string) {
  const hit = TRAIT_FACE.find(([key]) => text.includes(key));
  return hit ? hit[1] : null;
}

function hashFaces(seed: string): [number, number] {
  let hash = 0;
  for (const ch of seed) hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
  const first = FACE_POOL[hash % FACE_POOL.length] ?? 0;
  const rest = FACE_POOL.filter((face) => face !== first);
  return [first, rest[(hash >>> 3) % rest.length] ?? 1];
}

export function facesForTraits(traits: string[] | undefined): [number, number] {
  const found: number[] = [];
  for (const raw of traits ?? []) {
    const face = faceForTrait(raw.trim());
    if (face == null || found.includes(face)) continue;
    found.push(face);
    if (found.length >= 2) break;
  }
  if (found.length >= 2) return [found[0]!, found[1]!];
  const [first, second] = hashFaces((traits ?? []).join("|") || "none");
  if (found.length === 1) return [found[0]!, second === found[0] ? first : second];
  return [first, second];
}

const FACE_SKIP = new Set([5, 7]);

function nextFace(current: number) {
  let next = current + 1;
  while (next <= 9 && FACE_SKIP.has(next)) next += 1;
  return next > 9 ? null : next;
}

function autoFace(marks: PartMarks) {
  if (marks.head === "crippled" || PART_IDS.some((id) => marks[id] === "crippled")) return 6;
  if (PART_IDS.some((id) => marks[id] === "hurt")) return 9;
  return 0;
}

function FaceMarks({ face, r }: { face: number; r: number }) {
  const ink = "#1c1916";
  const cx = 60;
  const cy = 28;
  const dx = Math.max(4.2, r * 0.38);
  const ey = cy - r * 0.1;
  const er = Math.max(0.85, r * 0.09);
  const my = cy + r * 0.38;
  const mw = Math.max(3, r * 0.26);
  const line = { fill: "none", stroke: ink, strokeWidth: 1.15, strokeLinecap: "round" as const };
  const dot = (x: number, y: number, radius = er) => <circle cx={x} cy={y} r={radius} fill={ink} />;
  if (face === 1) {
    return (
      <g>
        {dot(cx - dx, ey)}
        {dot(cx + dx, ey)}
        <path d={`M${cx - mw} ${my} Q ${cx} ${my + r * 0.28} ${cx + mw} ${my}`} {...line} />
      </g>
    );
  }
  if (face === 2) {
    return (
      <g>
        <path d={`M${cx - dx - er} ${ey} h${er * 2.2}`} {...line} />
        <path d={`M${cx + dx - er} ${ey} h${er * 2.2}`} {...line} />
        <path d={`M${cx - mw * 0.7} ${my} h${mw * 1.4}`} {...line} />
      </g>
    );
  }
  if (face === 3) {
    return (
      <g>
        <path d={`M${cx - dx - er * 1.4} ${ey - er * 1.8} l${er * 2.6} ${er * 0.9}`} {...line} />
        <path d={`M${cx + dx + er * 1.4} ${ey - er * 1.8} l${-er * 2.6} ${er * 0.9}`} {...line} />
        {dot(cx - dx, ey)}
        {dot(cx + dx, ey)}
        <path d={`M${cx - mw} ${my + r * 0.16} Q ${cx} ${my - r * 0.16} ${cx + mw} ${my + r * 0.16}`} {...line} />
      </g>
    );
  }
  if (face === 4) {
    return (
      <g>
        {dot(cx - dx, ey, er * 1.45)}
        {dot(cx + dx, ey, er * 1.45)}
        <ellipse cx={cx} cy={my + 1} rx={er * 0.9} ry={er * 1.15} fill="none" stroke={ink} strokeWidth="1.15" />
      </g>
    );
  }
  if (face === 5) {
    return (
      <g>
        <path d={`M${cx - dx - er} ${ey - er * 2.1} q${er} ${-er * 0.2} ${er * 2.2} ${er * 0.8}`} {...line} />
        <path d={`M${cx + dx + er} ${ey - er * 2.1} q${-er} ${-er * 0.2} ${-er * 2.2} ${er * 0.8}`} {...line} />
        {dot(cx - dx, ey)}
        {dot(cx + dx, ey)}
        <path d={`M${cx - mw} ${my + r * 0.12} Q ${cx} ${my - r * 0.2} ${cx + mw} ${my + r * 0.12}`} {...line} />
      </g>
    );
  }
  if (face === 6) {
    return (
      <g>
        <path d={`M${cx - dx - er} ${ey} q${er} ${er * 0.7} ${er * 2} 0`} {...line} />
        <path d={`M${cx + dx - er} ${ey} q${er} ${er * 0.7} ${er * 2} 0`} {...line} />
        <path d={`M${cx - mw} ${my} q${mw * 0.35} ${er} ${mw * 0.7} 0 t${mw * 0.7} 0`} {...line} />
      </g>
    );
  }
  if (face === 7) {
    return (
      <g>
        {dot(cx - dx, ey, er * 1.25)}
        {dot(cx + dx, ey, er * 1.25)}
        <circle cx={cx} cy={my} r={er * 0.7} fill="none" stroke={ink} strokeWidth="1.15" />
      </g>
    );
  }
  if (face === 8) {
    return (
      <g>
        <path d={`M${cx - dx - er} ${ey - er * 1.5} h${er * 2.4}`} {...line} />
        <path d={`M${cx + dx - er * 0.4} ${ey - er * 2.2} l${er * 1.8} ${er * 0.8}`} {...line} />
        {dot(cx - dx, ey)}
        {dot(cx + dx, ey)}
        <path d={`M${cx - mw * 0.3} ${my} Q ${cx + mw * 0.4} ${my + r * 0.22} ${cx + mw} ${my - r * 0.05}`} {...line} />
      </g>
    );
  }
  if (face === 9) {
    return (
      <g>
        <path d={`M${cx - dx - er} ${ey} h${er * 2.1}`} {...line} />
        <path d={`M${cx + dx - er} ${ey} h${er * 2.1}`} {...line} />
        <path d={`M${cx - dx - er} ${ey - er * 0.15} q${er} ${er * 0.85} ${er * 2.1} 0`} {...line} />
        <path d={`M${cx + dx - er} ${ey - er * 0.15} q${er} ${er * 0.85} ${er * 2.1} 0`} {...line} />
        <path d={`M${cx - mw * 0.6} ${my} h${mw * 1.2}`} {...line} />
      </g>
    );
  }
  return (
    <g>
      {dot(cx - dx, ey)}
      {dot(cx + dx, ey)}
      <path d={`M${cx - mw * 0.55} ${my} h${mw * 1.1}`} {...line} />
    </g>
  );
}

function PoseDoll({
  pose,
  ink,
  fade,
  face,
  marks,
}: {
  pose: "flex" | "guard" | "root";
  ink: (id: BodyPartId) => string;
  fade: (id: BodyPartId) => number;
  face: number;
  marks: PartMarks;
}) {
  const line = (id: BodyPartId, width = 7) => ({
    fill: "none" as const,
    stroke: ink(id),
    strokeWidth: width,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    opacity: fade(id),
  });
  const hand = (id: BodyPartId, side: -1 | 1) => {
    const mark = marks[id];
    const shoulder = 60 + side * 14;
    if (pose === "flex") {
      if (mark === "crippled") {
        return (
          <g>
            <path d={`M${shoulder} 56 L${shoulder + side * 8} 112`} {...line(id)} />
            <circle cx={shoulder + side * 8} cy={116} r={4.5} fill={ink(id)} opacity={fade(id)} />
          </g>
        );
      }
      if (mark === "hurt") {
        return (
          <g>
            <path d={`M${shoulder} 54 Q${shoulder + side * 20} 72 ${shoulder + side * 14} 92`} {...line(id)} />
            <circle cx={shoulder + side * 14} cy={96} r={4.5} fill={ink(id)} opacity={fade(id)} />
          </g>
        );
      }
      return (
        <g>
          <path d={`M${shoulder} 52 Q${shoulder + side * 28} 62 ${shoulder + side * 24} 40 Q${shoulder + side * 20} 22 ${shoulder + side * 6} 20`} {...line(id)} />
          <circle cx={shoulder + side * 4} cy={18} r={5} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    if (pose === "guard") {
      if (mark === "crippled") {
        return (
          <g>
            <path d={`M${shoulder} 56 L${shoulder + side * 16} 108`} {...line(id)} />
            <circle cx={shoulder + side * 16} cy={112} r={4.5} fill={ink(id)} opacity={fade(id)} />
          </g>
        );
      }
      if (mark === "hurt") {
        return (
          <g>
            <path d={`M${shoulder} 54 Q${shoulder + side * 16} 78 ${shoulder + side * 6} 96`} {...line(id)} />
            <circle cx={shoulder + side * 6} cy={100} r={4.5} fill={ink(id)} opacity={fade(id)} />
          </g>
        );
      }
      return (
        <g>
          <path d={`M${shoulder} 54 Q${shoulder + side * 8} 48 ${60 + side * 8} 62`} {...line(id, 6)} />
          <circle cx={60 + side * 8} cy={66} r={5} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    if (mark === "crippled") {
      return (
        <g>
          <path d={`M${shoulder} 58 L${shoulder + side * 6} 108`} {...line(id)} />
          <circle cx={shoulder + side * 6} cy={112} r={4.5} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    if (mark === "hurt") {
      return (
        <g>
          <path d={`M${shoulder} 58 Q${shoulder + side * 18} 78 ${shoulder + side * 22} 96`} {...line(id)} />
          <circle cx={shoulder + side * 22} cy={100} r={4.5} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    return (
      <g>
        <path d={`M${shoulder} 58 Q${shoulder + side * 16} 70 ${shoulder + side * 18} 84`} {...line(id)} />
        <circle cx={shoulder + side * 18} cy={88} r={5} fill={ink(id)} opacity={fade(id)} />
      </g>
    );
  };
  const leg = (id: BodyPartId, side: -1 | 1) => {
    const mark = marks[id];
    const hip = 60 + side * 8;
    if (pose === "root") {
      if (mark === "crippled") {
        return (
          <g>
            <path d={`M${hip} 96 Q${hip + side * 18} 112 ${hip + side * 6} 124`} {...line(id, 8)} />
            <path d={`M${hip + side * 6} 124 L${hip + side * 22} 132`} {...line(id, 7)} />
            <ellipse cx={hip + side * 24} cy={134} rx={8} ry={4} fill={ink(id)} opacity={fade(id)} />
          </g>
        );
      }
      if (mark === "hurt") {
        return (
          <g>
            <path d={`M${hip} 96 Q${hip + side * 4} 118 ${hip + side * 10} 142`} {...line(id, 8)} />
            <ellipse cx={hip + side * 12} cy={146} rx={8} ry={4} fill={ink(id)} opacity={fade(id)} />
          </g>
        );
      }
      return (
        <g>
          <path d={`M${hip} 94 L${hip + side * 22} 142`} {...line(id, 8)} />
          <ellipse cx={hip + side * 24} cy={146} rx={9} ry={4.2} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    if (mark === "crippled") {
      return (
        <g>
          <path d={`M${hip} 96 Q${hip + side * 14} 112 ${hip + side * 2} 124`} {...line(id, 8)} />
          <path d={`M${hip + side * 2} 124 L${hip + side * 16} 130`} {...line(id, 7)} />
          <ellipse cx={hip + side * 18} cy={132} rx={8} ry={4} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    if (mark === "hurt") {
      return (
        <g>
          <path d={`M${hip} 96 Q${60 + side * 2} 120 ${hip + side * 4} 142`} {...line(id, 8)} />
          <ellipse cx={hip + side * 6} cy={146} rx={8} ry={4} fill={ink(id)} opacity={fade(id)} />
        </g>
      );
    }
    const wide = pose === "flex" ? 16 : 12;
    return (
      <g>
        <path d={`M${hip} 96 Q${hip + side * wide * 0.4} 118 ${hip + side * wide} 142`} {...line(id, 8)} />
        <ellipse cx={hip + side * wide} cy={146} rx={8} ry={4.2} fill={ink(id)} opacity={fade(id)} />
      </g>
    );
  };
  const torso = marks.torso;
  const headDrop = marks.head === "crippled" ? 14 : marks.head === "hurt" ? 6 : 0;
  const chest =
    torso === "crippled"
      ? "M50 70 Q60 86 70 70 L74 108 Q60 118 46 108 Z"
      : torso === "hurt"
        ? "M48 58 Q60 66 72 58 L74 98 Q60 106 46 98 Z"
        : pose === "flex"
          ? "M42 50 Q60 40 78 50 L80 96 Q60 108 40 96 Z"
          : "M46 50 Q60 46 74 50 L76 98 Q60 108 44 98 Z";
  return (
    <g>
      <path d="M28 150h64" stroke="currentColor" strokeWidth="1" opacity="0.25" />
      {leg("rfoot", -1)}
      {leg("lfoot", 1)}
      <path d={chest} fill={ink("torso")} opacity={fade("torso")} />
      {pose === "flex" && torso === "ok" ? (
        <path d="M50 62h8M62 62h8" stroke="currentColor" strokeWidth="1.4" opacity="0.35" />
      ) : null}
      {hand("rhand", -1)}
      {hand("lhand", 1)}
      <g transform={`translate(0 ${headDrop})`}>
        <circle cx="60" cy="28" r={marks.head === "crippled" ? 10 : 12} fill={ink("head")} opacity={fade("head")} />
        <FaceMarks face={face} r={marks.head === "crippled" ? 9 : 11} />
      </g>
    </g>
  );
}

function Hinge({
  className,
  width,
  height,
  ox,
  oy,
  children,
}: {
  className?: string;
  width: number;
  height: number;
  ox: number;
  oy: number;
  children: React.ReactNode;
}) {
  return (
    <g className={className} style={{ transformBox: "fill-box", transformOrigin: `${ox}px ${oy}px` }}>
      <rect x="0" y="0" width={width} height={height} fill="transparent" pointerEvents="none" />
      {children}
    </g>
  );
}

function Bone({ d, color, width, edge }: { d: string; color: string; width: number; edge: string }) {
  return (
    <g>
      <path d={d} fill="none" stroke={edge} strokeWidth={width + 3.2} strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
    </g>
  );
}
function ToonFace({ face, edge }: { face: number; edge: string }) {
  const line = { fill: "none" as const, stroke: edge, strokeWidth: 1.8, strokeLinecap: "round" as const };
  const eye = (cx: number, r = 2.2) => <circle cx={cx} cy="34" r={r} fill={edge} />;
  if (face === 1) {
    return (
      <g>
        <path d="M51 32 Q54 35 57 32" {...line} />
        <path d="M63 32 Q66 35 69 32" {...line} />
        <path d="M50 44 Q60 56 70 44 Q60 50 50 44 Z" fill="#fff" stroke={edge} strokeWidth="1.8" />
      </g>
    );
  }
  if (face === 2) return (<g><path d="M50 34 h6" {...line} /><path d="M64 34 h6" {...line} /><path d="M54 46 h12" {...line} /></g>);
  if (face === 3) return (<g><path d="M48 30 l6 2" {...line} /><path d="M72 30 l-6 2" {...line} />{eye(53)}{eye(67)}<path d="M52 48 Q60 42 68 48" {...line} /></g>);
  if (face === 4) return (<g>{eye(53, 3)}{eye(67, 3)}<ellipse cx="60" cy="46" rx="2.2" ry="3" fill="none" stroke={edge} strokeWidth="1.8" /></g>);
  if (face === 5) return (<g><path d="M48 30 q4 -2 8 2" {...line} /><path d="M72 30 q-4 -2 -8 2" {...line} />{eye(53)}{eye(67)}<path d="M52 48 Q60 42 68 48" {...line} /></g>);
  if (face === 6) return (<g><path d="M50 34 q3 3 6 0" {...line} /><path d="M64 34 q3 3 6 0" {...line} /><path d="M54 46 q3 2 6 0 t6 0" {...line} /></g>);
  if (face === 7) return (<g>{eye(53, 2.8)}{eye(67, 2.8)}<circle cx="60" cy="46" r="2" fill="none" stroke={edge} strokeWidth="1.8" /></g>);
  if (face === 8) return (<g><path d="M48 32 l6 -2" {...line} /><path d="M72 32 l-6 -2" {...line} />{eye(53)}{eye(67)}<path d="M50 44 Q60 54 70 44" {...line} /></g>);
  if (face === 9) return (<g><path d="M50 35 q3 2 6 0" {...line} /><path d="M64 35 q3 2 6 0" {...line} /><path d="M56 46 h8" {...line} /></g>);
  if (face === 10) {
    return (
      <g>
        <path d="M46 27 l9 4" {...line} />
        <path d="M74 27 l-9 4" {...line} />
        {eye(52, 3.1)}
        {eye(68, 3.1)}
        <circle cx="52" cy="33.2" r="1" fill="#fff" />
        <circle cx="68" cy="33.2" r="1" fill="#fff" />
        <path d="M49 46 L53 51 L57 45 L61 52 L65 45 L69 51 L73 46" {...line} />
        <path d="M47 40 L43 47" {...line} />
        <path d="M73 40 L77 47" {...line} />
      </g>
    );
  }
  return (
    <g>
      {eye(53)}
      {eye(67)}
      <path d="M54 46 h12" {...line} />
    </g>
  );
}

const HAIR_COLORS = ["#241c18", "#6a3b22", "#e2b34a", "#8c2e2e", "#cfc8bc", "#1e3a5f"];

function readHair(code: string) {
  if (/^a[0-7][0-9a-f]{6}/.test(code)) {
    const hatOn = code[8] === "t";
    return {
      style: Number(code[1]),
      color: `#${code.slice(2, 8)}`,
      hat: hatOn ? Number(code[9]) : 0,
      hatColor: hatOn ? `#${code.slice(10, 16)}` : "#241c18",
    };
  }
  if (/^[0-7][0-5]/.test(code)) {
    return { style: Number(code[0]), color: HAIR_COLORS[Number(code[1])] ?? "#241c18", hat: 0, hatColor: "#241c18" };
  }
  return null;
}

function HairBack({ code }: { code: string }) {
  const hair = readHair(code);
  if (!hair) return null;
  const fill = hair.color;
  const edge = "#2a221c";
  if (hair.style === 5) {
    return (
      <g fill={fill} stroke={edge} strokeWidth="1.1">
        <path d="M44 34 Q42 28 44 46 L48 58 L52 46 Q50 32 48 28 Z" />
        <path d="M76 34 Q78 28 76 46 L72 58 L68 46 Q70 32 72 28 Z" />
      </g>
    );
  }
  if (hair.style === 1) return <path d="M46 30 Q44 22 60 20 Q76 22 74 30 L73 44 Q60 40 47 44 Z" fill={fill} stroke={edge} strokeWidth="1.1" />;
  if (hair.style === 2) return <path d="M62 28 Q70 20 76 30 L74 46 Q68 40 64 32 Z" fill={fill} stroke={edge} strokeWidth="1.1" />;
  return null;
}

function HairFront({ code }: { code: string }) {
  const hair = readHair(code);
  if (!hair) return null;
  const { style } = hair;
  const fill = hair.color;
  const edge = "#2a221c";
  const ink = { fill, stroke: edge, strokeWidth: 1.1, strokeLinejoin: "round" as const };
  if (style === 0) return <path d="M48 28 Q60 18 72 28 Q68 23 60 22 Q52 23 48 28 Z" {...ink} />;
  if (style === 1) return <path d="M48 26 Q60 18 72 26 L70 24 Q60 20 50 24 Z" {...ink} />;
  if (style === 2) return <path d="M46 26 Q64 16 74 28 L70 24 Q58 18 50 26 Z" {...ink} />;
  if (style === 3) {
    return (
      <g>
        <circle cx="60" cy="18" r="4" {...ink} />
        <path d="M49 28 Q60 20 71 28 Q66 24 60 23 Q54 24 49 28 Z" {...ink} />
      </g>
    );
  }
  if (style === 4) {
    return (
      <g fill={fill} stroke={edge} strokeWidth="1" strokeLinejoin="round">
        <path d="M50 24 L52 14 L56 24 Z" />
        <path d="M56 22 L60 12 L64 22 Z" />
        <path d="M64 24 L68 14 L72 24 Z" />
      </g>
    );
  }
  if (style === 6) return <path d="M47 32 Q60 20 73 32 L71 28 Q60 23 49 28 Z" {...ink} />;
  if (style === 7) {
    return (
      <g fill={fill}>
        <circle cx="54" cy="22" r="0.9" />
        <circle cx="58" cy="20" r="0.9" />
        <circle cx="62" cy="20" r="0.9" />
        <circle cx="66" cy="22" r="0.9" />
      </g>
    );
  }
  return <path d="M48 28 Q60 18 72 28 L70 24 Q60 20 50 24 Z" {...ink} />;
}

function HatMark({ code }: { code: string }) {
  const hair = readHair(code);
  if (!hair?.hat) return null;
  const fill = hair.hatColor;
  const ink = { fill, stroke: "#2a221c", strokeWidth: 1.1, strokeLinejoin: "round" as const };
  if (hair.hat === 2) return <path d="M50 26 Q60 16 70 26 Q66 20 60 19 Q54 20 50 26 Z" {...ink} />;
  if (hair.hat === 3) {
    return (
      <g>
        <path d="M52 24 Q60 16 68 24 Q64 20 60 19 Q56 20 52 24 Z" {...ink} />
        <path d="M44 25 H76 L75 28 H45 Z" {...ink} />
      </g>
    );
  }
  return (
    <g>
      <path d="M50 25 Q60 16 70 25 Q66 20 60 19 Q54 20 50 25 Z" {...ink} />
      <path d="M46 25 H74 L73 28 H47 Z" {...ink} />
    </g>
  );
}

function dollInk(fill: string) {
  return { fill, stroke: "#2a221c", strokeWidth: 1.15, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
}

function dollNameHash(name: string) {
  let hash = 0;
  for (const ch of name) hash = (Math.imul(hash, 33) + ch.charCodeAt(0)) >>> 0;
  return hash;
}

const wearColorCache = new Map<string, string>();

function DollWear({ code }: { code: string }) {
  const hat = code.startsWith("hat:");
  const raw = code.slice(hat ? 4 : 5);
  const name = raw === "赤色長髮" ? raw : stripLookColor(raw);
  const wardrobe = useQuery({
    queryKey: ["wardrobe"],
    queryFn: () => listWardrobeFn(),
    staleTime: 60_000,
  });
  const row = (wardrobe.data ?? []).find((item) => item.kind === (hat ? "帽子" : "髮型") && item.name === raw);
  const src = row?.src || (row?.ready ? wardrobePath(row.id, false, row.updatedAt) : "");
  const [sampled, setSampled] = useState(() => wearColorCache.get(code) || hexOfLook(raw));
  useEffect(() => {
    const known = wearColorCache.get(code);
    if (known) {
      setSampled(known);
      return;
    }
    const fallback = hexOfLook(raw);
    setSampled(fallback);
    if (!src) return;
    let stop = false;
    void sampleItemColor(src).then((hex) => {
      if (stop) return;
      const next = hex || fallback;
      wearColorCache.set(code, next);
      setSampled(next);
    });
    return () => {
      stop = true;
    };
  }, [code, raw, src]);
  const ink = dollInk(sampled || hexOfLook(raw));
  const paint = ink;
  if (hat || name === "兜帽" || name === "棒球帽" || name === "禮帽" || name === "毛線帽") {
    if (name === "禮帽") {
      return (
        <g>
          <path d="M52 24 H68 V14 H52 Z" {...ink} />
          <path d="M44 24 H76 L75 28 H45 Z" {...ink} />
        </g>
      );
    }
    if (name === "毛線帽") {
      return (
        <g>
          <path d="M49 27 Q60 14 71 27 Q66 20 60 19 Q54 20 49 27 Z" {...ink} />
          <circle cx="60" cy="15" r="2.2" {...ink} />
        </g>
      );
    }
    if (name === "兜帽") {
      return <path d="M46 34 Q44 16 60 14 Q76 16 74 34 Q68 24 60 22 Q52 24 46 34 Z" {...ink} />;
    }
  }
  if (name === "棒球帽") {
    return (
      <g>
        <path d="M50 26 Q60 15 70 26 Q65 20 60 19 Q55 20 50 26 Z" {...ink} />
        <path d="M48 25 H78 L76 28 H50 Z" {...ink} />
      </g>
    );
  }
  if (hat) {
    const kind = dollNameHash(name) % 4;
    if (kind === 1) return <path d="M52 24 H68 V14 H52 Z M44 24 H76 L75 28 H45 Z" {...ink} />;
    if (kind === 2) return <path d="M49 27 Q60 14 71 27 Q66 20 60 19 Q54 20 49 27 Z" {...ink} />;
    if (kind === 3) return <path d="M46 34 Q44 16 60 14 Q76 16 74 34 Q68 24 60 22 Q52 24 46 34 Z" {...ink} />;
    return (
      <g>
        <path d="M50 26 Q60 15 70 26 Q65 20 60 19 Q55 20 50 26 Z" {...ink} />
        <path d="M48 25 H78 L76 28 H50 Z" {...ink} />
      </g>
    );
  }
  if (name === "齊耳短髮") return <path d="M47 30 Q44 20 60 18 Q76 20 73 30 L72 44 Q60 40 48 44 Z" {...paint} />;
  if (name === "層次短髮") {
    return <path d="M48 28 L52 20 L56 30 L60 16 L64 30 L68 20 L72 28 L70 36 L64 32 L60 40 L56 32 L50 38 Z" {...paint} />;
  }
  if (name === "側分短髮") return <path d="M46 30 Q62 16 76 26 L74 34 Q64 22 50 28 Z" {...paint} />;
  if (name === "寸頭") {
    return (
      <g fill={paint.fill}>
        <circle cx="52" cy="24" r="1" />
        <circle cx="56" cy="21" r="1" />
        <circle cx="60" cy="20" r="1" />
        <circle cx="64" cy="21" r="1" />
        <circle cx="68" cy="24" r="1" />
      </g>
    );
  }
  if (name === "精靈短髮") return <path d="M48 30 Q60 18 70 26 L76 34 L68 28 Q60 22 50 28 Z" {...paint} />;
  if (name === "直長髮") {
    return (
      <g>
        <path d="M48 28 Q60 16 72 28 L70 24 Q60 20 50 24 Z" {...paint} />
        <path d="M46 32 H52 L50 68 H46 Z" {...paint} />
        <path d="M68 32 H74 L74 68 H68 Z" {...paint} />
      </g>
    );
  }
  if (name === "大波浪") {
    return (
      <g>
        <path d="M48 28 Q60 16 72 28 Q66 22 60 21 Q54 22 48 28 Z" {...paint} />
        <path d="M46 32 Q42 46 48 58 Q52 48 50 36 Z" {...paint} />
        <path d="M74 32 Q78 46 72 58 Q68 48 70 36 Z" {...paint} />
      </g>
    );
  }
  if (name === "齊腰長髮") {
    return (
      <g>
        <path d="M48 28 Q60 16 72 28 Q66 22 60 21 Q54 22 48 28 Z" {...paint} />
        <path d="M45 32 H50 L48 78 H44 Z" {...paint} />
        <path d="M70 32 H75 L76 78 H71 Z" {...paint} />
      </g>
    );
  }
  if (name === "低髻") return <circle cx="74" cy="48" r="4.5" {...paint} />;
  if (name === "高髻") {
    return (
      <g>
        <circle cx="60" cy="15" r="5" {...paint} />
        <path d="M50 28 Q60 20 70 28 Q64 23 60 22 Q56 23 50 28 Z" {...paint} />
      </g>
    );
  }
  if (name === "高馬尾") {
    return (
      <g>
        <path d="M50 28 Q60 18 70 28 Q64 22 60 21 Q56 22 50 28 Z" {...paint} />
        <path d="M66 18 Q80 16 78 40 Q72 28 66 22 Z" {...paint} />
      </g>
    );
  }
  if (name === "低馬尾") {
    return (
      <g>
        <path d="M49 28 Q60 20 71 28 Q65 23 60 22 Q55 23 49 28 Z" {...paint} />
        <path d="M68 40 Q82 48 76 66 Q70 52 66 44 Z" {...paint} />
      </g>
    );
  }
  if (name === "側編") return <path d="M66 30 H72 L74 40 L68 44 L74 50 L68 54 L72 60 H66 Z" {...paint} />;
  if (name === "雙麻花") {
    return (
      <g>
        <path d="M46 32 H52 L50 42 L54 46 L50 52 L54 58 H48 Z" {...paint} />
        <path d="M68 32 H74 L76 42 L70 46 L76 52 L70 58 H68 Z" {...paint} />
      </g>
    );
  }
  if (name === "赤色長髮") {
    return (
      <g>
        <path d="M48 28 Q60 16 72 28 Q66 22 60 21 Q54 22 48 28 Z" {...ink} />
        <path d="M46 32 H52 L50 72 H46 Z" {...ink} />
        <path d="M68 32 H74 L74 72 H68 Z" {...ink} />
      </g>
    );
  }
  const kind = dollNameHash(name) % 6;
  if (kind === 0) return <path d="M48 28 Q60 18 72 28 L70 40 Q60 34 50 40 Z" {...paint} />;
  if (kind === 1) return <path d="M46 32 H52 L50 64 H46 Z M68 32 H74 L74 64 H68 Z M48 28 Q60 18 72 28 Z" {...paint} />;
  if (kind === 2) return <circle cx="60" cy="16" r="4.5" {...paint} />;
  if (kind === 3) return <path d="M50 26 Q60 14 78 30 L74 40 Q62 22 52 28 Z" {...paint} />;
  if (kind === 4) return <path d="M46 32 Q42 48 50 62 Q54 46 52 34 Z M74 32 Q78 48 70 62 Q66 46 68 34 Z" {...paint} />;
  return (
    <g fill={paint.fill}>
      <circle cx="54" cy="22" r="1.1" />
      <circle cx="60" cy="20" r="1.1" />
      <circle cx="66" cy="22" r="1.1" />
    </g>
  );
}

type PartHit = { cracks: number; blood: boolean };
type WearMap = Record<BodyPartId, PartHit>;
type CrackSet = { lines: string[]; blood: string };

function wearOf(shown: BodyParts, caps: BodyParts): WearMap {
  return Object.fromEntries(
    PART_IDS.map((id) => {
      const cap = caps[id] ?? 0;
      const value = Math.max(0, shown[id] ?? 0);
      const lost = Math.max(0, cap - value);
      const cracks = cap <= 0 ? 0 : value <= 0 ? Math.min(5, lost + 1) : Math.min(4, lost);
      return [id, { cracks, blood: false }];
    }),
  ) as WearMap;
}

const STAND_CRACKS: Record<BodyPartId, CrackSet> = {
  head: {
    lines: ["M54 28 L58 36", "M66 28 L62 38", "M52 34 L57 44", "M68 34 L63 44", "M58 26 L64 42"],
    blood: "M60 20 A16 16 0 0 1 60 52 Z",
  },
  torso: {
    lines: ["M56 74 L60 88", "M66 72 L64 90", "M52 84 L60 100", "M70 82 L62 102", "M60 70 L58 104"],
    blood: "M62 66 L84 74 L80 112 L60 116 Z",
  },
  rhand: {
    lines: ["M34 82 L30 94", "M26 90 L32 104", "M22 98 L30 110", "M36 88 L24 108", "M30 80 L18 112"],
    blood: "M18 96 L36 88 L32 116 L16 112 Z",
  },
  lhand: {
    lines: ["M86 82 L90 94", "M94 90 L88 104", "M98 98 L90 110", "M84 88 L96 108", "M90 80 L102 112"],
    blood: "M84 88 L102 96 L104 112 L88 116 Z",
  },
  rfoot: {
    lines: ["M46 116 L42 128", "M38 124 L44 138", "M34 132 L42 146", "M48 122 L36 140", "M42 114 L34 150"],
    blood: "M34 128 L50 122 L46 150 L30 148 Z",
  },
  lfoot: {
    lines: ["M74 116 L78 128", "M82 124 L76 138", "M86 132 L78 146", "M72 122 L84 140", "M78 114 L86 150"],
    blood: "M70 122 L86 128 L90 148 L74 150 Z",
  },
};

const HURT_CRACKS: Record<BodyPartId, CrackSet> = {
  head: STAND_CRACKS.head,
  torso: {
    lines: ["M54 90 L60 104", "M70 86 L66 102", "M50 96 L64 112", "M76 92 L64 110", "M58 88 L56 116"],
    blood: "",
  },
  rhand: {
    lines: ["M38 100 L32 114", "M30 108 L36 126", "M26 116 L34 132", "M40 104 L28 122", "M32 100 L24 132"],
    blood: "",
  },
  lhand: {
    lines: ["M80 100 L86 112", "M84 106 L78 118", "M88 102 L82 120", "M76 104 L90 116", "M82 98 L90 122"],
    blood: "",
  },
  rfoot: {
    lines: ["M46 118 L42 130", "M40 124 L46 140", "M36 132 L44 148", "M50 116 L38 136", "M38 120 L34 148"],
    blood: "",
  },
  lfoot: {
    lines: ["M72 118 L78 132", "M80 126 L86 142", "M76 134 L84 148", "M68 120 L82 138", "M84 122 L90 148"],
    blood: "",
  },
};

const DOWN_CRACKS: Record<BodyPartId, CrackSet> = {
  head: STAND_CRACKS.head,
  torso: {
    lines: ["M48 112 L56 122", "M62 108 L68 122", "M54 116 L64 128", "M70 112 L78 124", "M58 110 L66 130"],
    blood: "M40 118 L86 112 L84 132 L36 128 Z",
  },
  rhand: {
    lines: ["M42 114 L48 122", "M46 118 L54 126", "M40 120 L50 128", "M50 114 L58 124", "M44 112 L56 128"],
    blood: "M38 114 L58 118 L56 130 L36 124 Z",
  },
  lhand: {
    lines: ["M44 128 L36 136", "M38 132 L28 142", "M32 136 L22 146", "M46 130 L34 144", "M42 126 L24 148"],
    blood: "M24 132 L48 124 L44 144 L20 146 Z",
  },
  rfoot: {
    lines: ["M84 112 L94 118", "M92 114 L104 122", "M98 116 L110 124", "M86 118 L100 126", "M88 110 L112 126"],
    blood: "M78 114 L116 120 L108 130 L76 122 Z",
  },
  lfoot: {
    lines: ["M84 124 L94 130", "M92 126 L106 132", "M100 128 L112 136", "M86 128 L98 136", "M86 122 L112 138"],
    blood: "M76 124 L114 128 L108 140 L74 132 Z",
  },
};

function PartCracks({ hit, marks }: { hit?: PartHit; marks: CrackSet }) {
  if (!hit || hit.cracks <= 0) return null;
  const lines = marks.lines.slice(0, Math.min(5, hit.cracks));
  return (
    <g>
      {lines.map((d) => (
        <path key={d} d={d} fill="none" stroke="#5c3a32" strokeWidth="1.2" strokeLinecap="round" />
      ))}
    </g>
  );
}

function ToonCostume({
  costume,
  shirt,
  where,
}: {
  costume?: FigureSpec["costume"];
  shirt: string;
  where: "back" | "front" | "hair" | "hat" | "face";
}) {
  const ink = "#2a221c";
  const line = { stroke: ink, strokeWidth: 1.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (!costume) return null;
  if (where === "back") {
    if (costume === "detective") {
      return <path d="M46 62 Q60 52 74 62 L72 74 Q60 66 48 74 Z" fill="#14181c" {...line} />;
    }
    if (costume === "border" || costume === "noble") {
      const cloth = costume === "noble" ? "#8c7040" : shirt;
      return (
        <g>
          <path d="M44 62 Q18 96 30 124 H50 Q38 96 50 66 Z" fill={cloth} {...line} />
          <path d="M76 62 Q102 96 90 124 H70 Q82 96 70 66 Z" fill={cloth} {...line} />
        </g>
      );
    }
    if (costume === "law") return <path d="M36 78 H84 L80 122 H40 Z" fill={shirt} {...line} />;
    return null;
  }
  if (where === "front") {
    if (costume === "student") {
      return (
        <g>
          <path d="M50 64 L60 80 L70 64" fill="#f4efe4" {...line} />
          <rect x="46" y="86" width="28" height="4" fill="#e6c15a" />
          <rect x="54" y="74" width="12" height="14" rx="1" fill="#f4efe4" {...line} />
        </g>
      );
    }
    if (costume === "detective") {
      return (
        <g>
          <path d="M50 64 L60 76 L70 64" fill="#f4efe4" {...line} />
          <path d="M57 68 L60 98 L63 68 Z" fill="#14181c" />
          <path d="M48 66 Q40 76 44 86" fill="none" stroke="#14181c" strokeWidth="2.4" />
          <path d="M72 66 Q80 76 76 86" fill="none" stroke="#14181c" strokeWidth="2.4" />
          <rect x="46" y="90" width="28" height="3.5" fill="#14181c" />
        </g>
      );
    }
    if (costume === "police") {
      return (
        <g>
          <rect x="46" y="84" width="28" height="5" fill="#f4efe4" {...line} />
          <circle cx="60" cy="76" r="5" fill="#f2d36b" {...line} />
          <rect x="46" y="64" width="8" height="4" fill="#f2d36b" />
          <rect x="66" y="64" width="8" height="4" fill="#f2d36b" />
        </g>
      );
    }
    if (costume === "border") return <path d="M48 66 L72 98" fill="none" stroke="#d7c4a3" strokeWidth="4" strokeLinecap="round" />;
    if (costume === "noble") return <path d="M60 70 l7 7 l-7 12 l-7 -12 Z" fill="#c6a15b" {...line} />;
    if (costume === "rich") {
      return (
        <g>
          <circle cx="54" cy="78" r="2.2" fill="#f3e2b0" />
          <circle cx="60" cy="84" r="2.2" fill="#f3e2b0" />
          <circle cx="66" cy="90" r="2.2" fill="#f3e2b0" />
          <path d="M68 70 q8 10 2 20" fill="none" stroke="#f3e2b0" strokeWidth="2" />
        </g>
      );
    }
    if (costume === "elite") {
      return (
        <g>
          <path d="M52 64 L60 96 L68 64" fill="#f7f3ea" {...line} />
          <path d="M40 70 Q28 90 36 104 Q48 90 48 74 Z" fill={shirt} {...line} />
          <path d="M80 70 Q92 90 84 104 Q72 90 72 74 Z" fill={shirt} {...line} />
          <g className="doll-book">
            <path d="M46 78 H60 V98 H46 Z" fill="#f7f3ea" {...line} />
            <path d="M60 78 H74 V98 H60 Z" fill="#efe6d4" {...line} />
            <path d="M48 82 H58 M48 86 H57 M48 90 H58 M62 82 H72 M62 86 H71 M62 90 H72" stroke="#7f97a0" strokeWidth="1" />
          </g>
          <rect x="76" y="90" width="7" height="16" rx="3" fill="#efe6d4" {...line} />
        </g>
      );
    }
    if (costume === "spice") {
      return (
        <g>
          <path d="M48 70 H72 L70 104 H50 Z" fill="#f4efe4" {...line} />
          <circle cx="74" cy="86" r="5" fill="#f3e2b0" {...line} />
        </g>
      );
    }
    if (costume === "common") return <rect x="44" y="90" width="32" height="4" fill="#2a221c" />;
    if (costume === "hill") return <path d="M44 64 Q60 76 76 64 Q60 70 44 64 Z" fill="#c4a574" {...line} />;
    if (costume === "army") {
      return (
        <g>
          <path d="M46 66 L74 102" fill="none" stroke="#d2c07a" strokeWidth="4" strokeLinecap="round" />
          <circle cx="70" cy="74" r="4" fill="#d2c07a" {...line} />
        </g>
      );
    }
    if (costume === "law") {
      return (
        <g>
          <path d="M48 66 H72 L66 78 H54 Z" fill="#f4f4f4" {...line} />
          <path d="M54 78 V92 M66 78 V92" stroke="#f4f4f4" strokeWidth="3" />
        </g>
      );
    }
    if (costume === "poor") {
      return (
        <g>
          <path d="M46 98 L54 108 L62 96 L70 110 L78 98" fill="none" stroke={ink} strokeWidth="1.6" />
          <rect x="50" y="78" width="10" height="8" fill="#c4b8a8" {...line} />
        </g>
      );
    }
  }
  if (where === "hair") {
    const hair = "#2a221c";
    if (costume === "student" || costume === "common") return <path d="M46 32 Q60 18 74 32 Q66 26 60 26 Q54 26 46 32 Z" fill={hair} />;
    if (costume === "detective") return <path d="M46 31 Q60 24 74 31 Q68 36 60 34 Q52 36 46 31 Z" fill={hair} />;
    if (costume === "poor") return <path d="M46 30 L50 16 L56 30 L60 14 L66 30 L72 18 L76 32" fill={hair} />;
    if (costume === "noble" || costume === "rich") return <path d="M44 34 Q52 18 60 28 Q68 16 76 34 Q68 26 60 30 Q52 26 44 34 Z" fill={hair} />;
    if (costume === "elite") {
      return (
        <g>
          <path d="M48 36 Q42 20 54 24 Q50 34 48 38" fill={hair} />
          <path d="M72 36 Q78 20 66 24 Q70 34 72 38" fill={hair} />
          <circle cx="60" cy="14" r="6" fill={hair} {...line} />
          <path d="M55 13 H65" stroke="#d5e6ea" strokeWidth="1.6" />
        </g>
      );
    }
    if (costume === "hill") return <path d="M42 30 L48 18 L54 32 M66 32 L72 16 L80 30" fill={hair} />;
    return null;
  }
  if (where === "hat") {
    if (costume === "student") {
      return (
        <g>
          <path d="M40 20 H80 L60 14 Z" fill="#1d245c" {...line} />
          <rect x="57" y="18" width="6" height="5" fill="#1d245c" {...line} />
          <circle cx="74" cy="22" r="2" fill="#e6c15a" />
        </g>
      );
    }
    if (costume === "detective") {
      return (
        <g>
          <rect x="48" y="12" width="24" height="10" rx="2" fill="#2a221c" {...line} />
          <path d="M36 22 H84 L78 27 H42 Z" fill="#2a221c" {...line} />
        </g>
      );
    }
    if (costume === "police") {
      return (
        <g>
          <rect x="50" y="12" width="20" height="10" fill="#163e86" {...line} />
          <path d="M40 22 H82 L76 27 H44 Z" fill="#163e86" {...line} />
        </g>
      );
    }
    if (costume === "border" || costume === "hill") {
      const cloth = costume === "hill" ? "#c4a574" : shirt;
      return <path d="M40 28 Q60 2 80 28 Q72 36 60 32 Q48 36 40 28 Z" fill={cloth} {...line} />;
    }
    if (costume === "noble") return <path d="M44 20 L48 10 L54 20 L60 8 L66 20 L72 10 L76 20 V26 H44 Z" fill="#e6c15a" {...line} />;
    if (costume === "rich") {
      return (
        <g>
          <rect x="48" y="4" width="24" height="16" fill="#2a221c" {...line} />
          <path d="M38 20 H82 L76 26 H44 Z" fill="#2a221c" {...line} />
        </g>
      );
    }
    if (costume === "spice") return <path d="M42 24 Q60 12 78 24 Q70 32 60 28 Q50 32 42 24 Z" fill="#f3e2b0" {...line} />;
    if (costume === "elite") {
      return (
        <g>
          <path d="M44 24 Q60 10 76 24 Q68 18 60 18 Q52 18 44 24 Z" fill="#1c3140" {...line} />
          <path d="M52 20 Q60 15 68 20" fill="none" stroke="#d5e6ea" strokeWidth="1.3" />
        </g>
      );
    }
    if (costume === "army") return <path d="M42 16 H78 L68 28 H40 Z" fill="#2f4a32" {...line} />;
    if (costume === "law") {
      return (
        <g>
          <rect x="44" y="10" width="32" height="6" fill="#1a1a1a" {...line} />
          <rect x="54" y="16" width="12" height="8" fill="#1a1a1a" {...line} />
        </g>
      );
    }
  }
  if (where === "face" && costume === "elite") {
    return (
      <g fill="none" stroke={ink} strokeWidth="1.4">
        <circle cx="53" cy="34" r="4.2" />
        <circle cx="67" cy="34" r="4.2" />
        <path d="M57 34 H63" />
      </g>
    );
  }
  return null;
}

function DollHead({
  face,
  costume,
  shirt,
  skin,
  transform,
  crack,
  style,
}: {
  face: number;
  costume?: FigureSpec["costume"];
  shirt: string;
  skin: string;
  transform: string;
  crack?: PartHit;
  style?: string;
}) {
  const edge = "#2a221c";
  const line = { stroke: edge, strokeWidth: 2.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const named = Boolean(style && (style.startsWith("hair:") || style.startsWith("hat:")));
  const hair = style && !named ? readHair(style) : null;
  return (
    <g transform={transform}>
      {hair ? <HairBack code={style!} /> : null}
      <circle cx="48" cy="40" r="5" fill={skin} {...line} />
      <circle cx="72" cy="40" r="5" fill={skin} {...line} />
      <circle cx="60" cy="36" r="16" fill={skin} {...line} />
      {named ? <g transform="translate(60 30) scale(1.55) translate(-60 -30)"><DollWear code={style!} /></g> : hair ? (
        <>
          <HairFront code={style!} />
          <HatMark code={style!} />
        </>
      ) : (
        <>
          <ToonCostume costume={costume} shirt={shirt} where="hair" />
          <ToonCostume costume={costume} shirt={shirt} where="hat" />
        </>
      )}
      <ToonFace face={face} edge={edge} />
      <ToonCostume costume={costume} shirt={shirt} where="face" />
      <PartCracks hit={crack} marks={STAND_CRACKS.head} />
    </g>
  );
}

function WoundSequence({
  stance,
  face,
  shirt,
  skin,
  wear,
  costume,
  style,
}: {
  stance: "hurt" | "down";
  face: number;
  shirt: string;
  skin: string;
  wear?: WearMap;
  costume?: FigureSpec["costume"];
  style?: string;
}) {
  const edge = "#2a221c";
  const line = { stroke: edge, strokeWidth: 2.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const head = (transform: string) => (
    <DollHead face={face} costume={costume} shirt={shirt} skin={skin} transform={transform} crack={wear?.head} style={style} />
  );
  const cracks = stance === "hurt" ? HURT_CRACKS : DOWN_CRACKS;
  const mark = costume === "student" ? null : <ToonCostume costume={costume} shirt={shirt} where="front" />;
  if (stance === "hurt") {
    return (
      <g className="pose-hurt">
        <ellipse cx="64" cy="152" rx="34" ry="5" fill="#b7ad9e" />
        <g className="k-leg-r">
          <path d="M46 110 Q38 128 34 146 Q32 152 46 150 Q54 132 58 114 Z" fill={skin} {...line} />
          <PartCracks hit={wear?.rfoot} marks={cracks.rfoot} />
        </g>
        <g className="k-leg-l">
          <path d="M68 108 Q80 128 88 146 Q94 152 80 150 Q70 130 64 112 Z" fill={skin} {...line} />
          <PartCracks hit={wear?.lfoot} marks={cracks.lfoot} />
        </g>
        <g className="k-body">
          <path d="M40 88 Q58 68 82 82 L86 118 Q60 130 38 114 Z" fill={shirt} {...line} />
          {costume === "student" ? (
            <g>
              <path d="M54 86 L64 100 L76 86" fill="#f4efe4" {...line} />
              <rect x="48" y="106" width="26" height="4" fill="#e6c15a" />
            </g>
          ) : (
            <g transform="translate(0, 22) rotate(8 60 90)">{mark}</g>
          )}
          <PartCracks hit={wear?.torso} marks={cracks.torso} />
        </g>
        <g className="k-arm-r">
          <path d="M40 94 Q26 110 24 130 Q22 138 34 136 Q40 118 50 102 Z" fill={skin} {...line} />
          <PartCracks hit={wear?.rhand} marks={cracks.rhand} />
        </g>
        <g className="k-arm-l">
          <path d="M78 98 Q92 110 86 124 Q72 126 68 112 Z" fill={skin} {...line} />
          <PartCracks hit={wear?.lhand} marks={cracks.lhand} />
        </g>
        <g className="k-head">{head("translate(10, 18) rotate(18 60 36)")}</g>
      </g>
    );
  }
  return (
    <g className="pose-down">
      <ellipse cx="72" cy="138" rx="50" ry="6" fill="#b7ad9e" />
      <g className="d-leg">
        <path d="M78 114 Q104 108 114 118 Q116 126 100 128 Q84 126 74 118 Z" fill={skin} {...line} />
        <PartCracks hit={wear?.rfoot} marks={cracks.rfoot} />
        <path d="M76 122 Q104 124 114 132 Q108 138 90 134 Q78 130 72 124 Z" fill={skin} {...line} />
        <PartCracks hit={wear?.lfoot} marks={cracks.lfoot} />
      </g>
      <g className="d-body">
        <path d="M36 108 Q62 96 86 110 Q88 130 60 134 Q34 130 32 114 Z" fill={shirt} {...line} />
        {costume === "student" ? <path d="M46 110 L56 120 L66 110" fill="#f4efe4" /> : (
          <g transform="translate(8, 36) rotate(-72 60 110) scale(0.8)">{mark}</g>
        )}
        <PartCracks hit={wear?.torso} marks={cracks.torso} />
        {costume === "student" ? <path d="M90 136 H106 V148 H90 Z" fill="#f7f3ea" {...line} /> : null}
      </g>
      <g className="d-arm-r">
        <PartCracks hit={wear?.rhand} marks={cracks.rhand} />
      </g>
      <g className="d-arm-l">
        <path d="M46 124 Q34 140 20 148 Q16 140 28 132 Q40 124 50 118 Z" fill={skin} {...line} />
        <PartCracks hit={wear?.lhand} marks={cracks.lhand} />
      </g>
      <g className="d-head">{head("translate(-34, 74) rotate(-78 60 36)")}</g>
    </g>
  );
}

function ToonDoll({
  marks,
  face,
  look,
  skin: skinColor,
  shirt: shirtColor,
  costume,
  stance = "ok",
  wear,
  joints = "1.5",
  style = "",
}: {
  marks: PartMarks;
  face: number;
  look: "plain" | "cap" | "cat" | "hood";
  skin?: string;
  shirt?: string;
  costume?: FigureSpec["costume"];
  stance?: "ok" | "hurt" | "down";
  wear?: WearMap;
  joints?: "1.5" | "2.0";
  style?: string;
}) {
  const skin = skinColor || (look === "cat" ? "#f6d2a8" : "#f4c396");
  const shirt = shirtColor || (look === "cap" ? "#2f8f62" : look === "cat" ? "#e07a3d" : "#3d8ed4");
  if (stance === "hurt" || stance === "down") {
    return <WoundSequence stance={stance} face={face} shirt={shirt} skin={skin} wear={wear} costume={costume} style={style} />;
  }
  const edge = "#2a221c";
  const line = { stroke: edge, strokeWidth: 2.4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const hurt = (id: BodyPartId) => !wear && marks[id] === "hurt";
  const gone = (id: BodyPartId) => !wear && marks[id] === "crippled";
  const headGone = gone("head");
  const boot = costume === "police" || costume === "army" || costume === "border" || costume === "detective" || costume === "law";
  const footFill = boot ? "#2a241f" : costume === "noble" || costume === "rich" ? "#3a2a22" : costume === "elite" ? "#3d4654" : skin;
  const handFill = costume === "police" || costume === "army" || costume === "border" ? "#1c1a18" : costume === "detective" ? "#3a3344" : skin;
  const crack = (d: string) => <path d={d} fill="none" stroke="#6b4034" strokeWidth="1.15" strokeLinecap="round" />;
  const shard = (points: string, fill: string) => <polygon points={points} fill={fill} {...line} />;
  if (joints !== "2.0") {
    return (
      <g className="doll-stance">
        <g className="doll-shake">
          <g className="doll-stamp">
            <g className="doll-shift">
              <g className="doll-root">
                <ellipse cx="60" cy="150" rx="34" ry="5" fill="#7d9a55" opacity="0.35" />
                {gone("rfoot") ? (
                  <g className="doll-leg-r">{shard("34,118 46,112 42,128", skin)}{shard("28,132 40,126 36,146", skin)}{shard("22,148 34,144 30,156", skin)}</g>
                ) : (
                  <g className="doll-leg-r">
                    <path d="M52 102 Q40 118 34 138 Q32 148 26 150 Q40 154 46 146 Q48 128 56 108 Z" fill={footFill} {...line} />
                    <PartCracks hit={wear?.rfoot} marks={STAND_CRACKS.rfoot} />
                  </g>
                )}
                {gone("lfoot") ? (
                  <g className="doll-leg-l">{shard("74,118 86,112 82,128", skin)}{shard("80,132 92,126 88,146", skin)}{shard("86,148 98,144 94,156", skin)}</g>
                ) : (
                  <g className="doll-leg-l">
                    <path d="M68 102 Q80 118 86 138 Q88 148 94 150 Q80 154 74 146 Q72 128 64 108 Z" fill={footFill} {...line} />
                    <PartCracks hit={wear?.lfoot} marks={STAND_CRACKS.lfoot} />
                  </g>
                )}
                {!gone("torso") ? <ToonCostume costume={costume} shirt={shirt} where="back" /> : null}
                {gone("torso") ? (
                  <g>{shard("46,62 62,56 58,78", shirt)}{shard("58,70 78,64 72,92", "#2f6eab")}{shard("44,86 64,80 54,108", shirt)}</g>
                ) : (
                  <g className="doll-body">
                    <path d="M46 64 Q60 56 74 64 L78 100 Q60 110 42 100 Z" fill={shirt} {...line} />
                    <path d="M48 66 Q42 72 40 80 Q46 76 50 68 Z" fill={shirt} {...line} />
                    <path d="M72 66 Q78 72 80 80 Q74 76 70 68 Z" fill={shirt} {...line} />
                    <PartCracks hit={wear?.torso} marks={STAND_CRACKS.torso} />
                    <ToonCostume costume={costume} shirt={shirt} where="front" />
                  </g>
                )}
                {gone("rhand") ? (
                  <g>{shard("18,70 30,64 26,82", skin)}{shard("10,86 24,80 16,100", shirt)}{shard("8,104 20,100 14,116", skin)}</g>
                ) : (
                  <g className="doll-arm">
                    <path d="M44 72 Q30 78 22 92 Q18 102 16 108 Q24 112 28 104 Q32 92 46 80 Z" fill={handFill} {...line} />
                    <PartCracks hit={wear?.rhand} marks={STAND_CRACKS.rhand} />
                  </g>
                )}
                {gone("lhand") ? (
                  <g>{shard("90,70 102,64 98,82", skin)}{shard("96,86 110,80 104,100", shirt)}{shard("100,104 112,100 106,116", skin)}</g>
                ) : (
                  <g className="doll-arm doll-wave">
                    <path d="M76 72 Q90 78 98 92 Q102 102 104 108 Q96 112 92 104 Q88 92 74 80 Z" fill={handFill} {...line} />
                    <PartCracks hit={wear?.lhand} marks={STAND_CRACKS.lhand} />
                  </g>
                )}
                {headGone ? (
                  <g>{shard("46,18 62,12 58,34", skin)}{shard("60,16 78,22 70,40", skin)}{crack("M52 22 L56 30 L50 38")}</g>
                ) : (
                  <g className="doll-nod">
                    <g className="doll-look">
                      <g className="doll-yawn">
                        {style ? <HairBack code={style} /> : null}
                        <circle cx="48" cy="40" r="5" fill={skin} {...line} />
                        <circle cx="72" cy="40" r="5" fill={skin} {...line} />
                        <circle cx="60" cy="36" r="16" fill={skin} {...line} />
                        <PartCracks hit={wear?.head} marks={STAND_CRACKS.head} />
                        {style && (style.startsWith("hair:") || style.startsWith("hat:")) ? <g transform="translate(60 30) scale(1.55) translate(-60 -30)"><DollWear code={style} /></g> : style && readHair(style) ? (
                          <>
                            <HairFront code={style} />
                            <HatMark code={style} />
                          </>
                        ) : (
                          <>
                            <ToonCostume costume={costume} shirt={shirt} where="hair" />
                            <ToonCostume costume={costume} shirt={shirt} where="hat" />
                          </>
                        )}
                        <ToonFace face={face} edge={edge} />
                        <ToonCostume costume={costume} shirt={shirt} where="face" />
                        <g className="doll-blink" opacity="0">
                          <path d="M50 34 Q54 36.5 58 34" fill="none" stroke={edge} strokeWidth="1.8" strokeLinecap="round" />
                          <path d="M62 34 Q66 36.5 70 34" fill="none" stroke={edge} strokeWidth="1.8" strokeLinecap="round" />
                        </g>
                      </g>
                    </g>
                  </g>
                )}
              </g>
            </g>
          </g>
        </g>
      </g>
    );
  }
  return (
    <g className="doll-stance">
    <g className="doll-shake">
    <g className="doll-stamp">
    <g className="doll-shift">
    <g className="doll-root">
      <ellipse cx="60" cy="150" rx="34" ry="5" fill="#7d9a55" opacity="0.35" />
      {!gone("torso") ? <ToonCostume costume={costume} shirt={shirt} where="back" /> : null}
      {gone("rfoot") && gone("lfoot") && gone("torso") ? null : (
        <Hinge className="doll-hip" width={120} height={158} ox={60} oy={88}>
          {gone("torso") ? (
            <g>
              {shard("44,86 64,80 54,108", shirt)}
              {shard("66,96 84,108 70,114", "#2a241f")}
            </g>
          ) : (
            <path d="M46 86 Q60 78 74 86 L76 112 Q60 120 44 112 Z" fill={shirt} {...line} />
          )}
          <circle cx="60" cy="88" r="3.2" fill={edge} />
          {gone("rfoot") ? (
            <g>
              {shard("34,118 46,112 42,128", skin)}
              {shard("28,132 40,126 36,146", skin)}
              {shard("22,148 34,144 30,156", skin)}
            </g>
          ) : (
            <g transform="translate(32,88)">
              <Hinge className="doll-leg-r" width={28} height={64} ox={16} oy={14}>
                <Bone d="M16 14 L8 36" color={footFill} width={11} edge={edge} />
                <circle cx="8" cy="36" r="4.4" fill={footFill} {...line} />
                {hurt("rfoot") ? crack("M14 22 L10 32") : null}
                <g transform="translate(0,26)">
                  <Hinge className="doll-shin-r" width={24} height={40} ox={8} oy={10}>
                    <Bone d="M8 10 L4 32" color={footFill} width={9} edge={edge} />
                    <ellipse cx="4" cy="36" rx="8" ry="4.2" fill={footFill} {...line} />
                  </Hinge>
                </g>
              </Hinge>
            </g>
          )}
          {gone("lfoot") ? (
            <g>
              {shard("74,118 86,112 82,128", skin)}
              {shard("80,132 92,126 88,146", skin)}
              {shard("86,148 98,144 94,156", skin)}
            </g>
          ) : (
            <g transform="translate(60,88)">
              <Hinge className="doll-leg-l" width={28} height={64} ox={12} oy={14}>
                <Bone d="M12 14 L20 36" color={footFill} width={11} edge={edge} />
                <circle cx="20" cy="36" r="4.4" fill={footFill} {...line} />
                {hurt("lfoot") ? crack("M14 22 L18 32") : null}
                <g transform="translate(8,26)">
                  <Hinge className="doll-shin-l" width={24} height={40} ox={12} oy={10}>
                    <Bone d="M12 10 L18 32" color={footFill} width={9} edge={edge} />
                    <ellipse cx="20" cy="36" rx="8" ry="4.2" fill={footFill} {...line} />
                  </Hinge>
                </g>
              </Hinge>
            </g>
          )}
          <PartCracks hit={wear?.rfoot} marks={STAND_CRACKS.rfoot} />
          <PartCracks hit={wear?.lfoot} marks={STAND_CRACKS.lfoot} />
        </Hinge>
      )}
      {gone("torso") ? (
        <g>
          {shard("46,62 62,56 58,78", shirt)}
          {shard("58,70 78,64 72,92", "#2f6eab")}
        </g>
      ) : (
        <Hinge className="doll-body" width={120} height={158} ox={60} oy={88}>
          <path d="M44 60 Q60 52 76 60 L78 90 Q60 98 42 90 Z" fill={shirt} {...line} />
          <path d="M48 64 Q42 70 40 78 Q46 74 50 66 Z" fill={shirt} {...line} />
          <path d="M72 64 Q78 70 80 78 Q74 74 70 66 Z" fill={shirt} {...line} />
          {hurt("torso") ? (
            <g>
              {crack("M52 68 L58 78 L54 86")}
              {crack("M66 66 L64 78 L72 86")}
            </g>
          ) : null}
          <PartCracks hit={wear?.torso} marks={STAND_CRACKS.torso} />
          <ToonCostume costume={costume} shirt={shirt} where="front" />
          {gone("rhand") ? (
            <g>
              {shard("18,70 30,64 26,82", skin)}
              {shard("10,86 24,80 16,100", shirt)}
              {shard("8,104 20,100 14,116", skin)}
            </g>
          ) : (
            <g transform="translate(14,52)">
              <Hinge className="doll-arm" width={36} height={52} ox={32} oy={16}>
                <Bone d="M32 16 L16 34" color={handFill} width={10} edge={edge} />
                <circle cx="16" cy="34" r="4.3" fill={handFill} {...line} />
                {hurt("rhand") ? crack("M28 22 L20 32") : null}
                <g transform="translate(8,24)">
                  <Hinge className="doll-elbow-r" width={24} height={36} ox={8} oy={10}>
                    <Bone d="M8 10 L4 28" color={handFill} width={8} edge={edge} />
                    <circle cx="4" cy="30" r="5" fill={handFill} {...line} />
                  </Hinge>
                </g>
              </Hinge>
            </g>
          )}
          {gone("lhand") ? (
            <g>
              {shard("90,70 102,64 98,82", skin)}
              {shard("96,86 110,80 104,100", shirt)}
              {shard("100,104 112,100 106,116", skin)}
            </g>
          ) : (
            <g transform="translate(70,52)">
              <Hinge className="doll-arm doll-wave" width={36} height={52} ox={4} oy={16}>
                <Bone d="M4 16 L20 34" color={handFill} width={10} edge={edge} />
                <circle cx="20" cy="34" r="4.3" fill={handFill} {...line} />
                {hurt("lhand") ? crack("M8 22 L16 32") : null}
                <g transform="translate(8,24)">
                  <Hinge className="doll-elbow-l" width={24} height={36} ox={12} oy={10}>
                    <Bone d="M12 10 L18 28" color={handFill} width={8} edge={edge} />
                    <circle cx="20" cy="30" r="5" fill={handFill} {...line} />
                  </Hinge>
                </g>
              </Hinge>
            </g>
          )}
          <PartCracks hit={wear?.rhand} marks={STAND_CRACKS.rhand} />
          <PartCracks hit={wear?.lhand} marks={STAND_CRACKS.lhand} />
          {headGone ? (
            <g>
              {shard("46,18 62,12 58,34", skin)}
              {shard("60,16 78,22 70,40", skin)}
              {shard("48,36 66,32 60,50", skin)}
              <path d="M50 28 L58 36 M58 28 L50 36" fill="none" stroke={edge} strokeWidth="2" strokeLinecap="round" />
              <path d="M66 30 L72 36 M72 30 L66 36" fill="none" stroke={edge} strokeWidth="2" strokeLinecap="round" />
              {crack("M52 22 L56 30 L50 38")}
            </g>
          ) : (
            <g className="doll-nod">
              <g className="doll-look">
                <g className="doll-yawn">
                  {style ? <HairBack code={style} /> : null}
                  <circle cx="48" cy="40" r="5" fill={skin} {...line} />
                  <circle cx="72" cy="40" r="5" fill={skin} {...line} />
                  <circle cx="60" cy="36" r="16" fill={skin} {...line} />
                  {hurt("head") ? (
                    <g>
                      {crack("M52 28 L58 36 L54 46")}
                      {crack("M66 26 L64 36 L72 42")}
                    </g>
                  ) : null}
                  <PartCracks hit={wear?.head} marks={STAND_CRACKS.head} />
                  {style && (style.startsWith("hair:") || style.startsWith("hat:")) ? <g transform="translate(60 30) scale(1.55) translate(-60 -30)"><DollWear code={style} /></g> : style && readHair(style) ? (
                    <>
                      <HairFront code={style} />
                      <HatMark code={style} />
                    </>
                  ) : (
                    <>
                      <ToonCostume costume={costume} shirt={shirt} where="hair" />
                      {!costume && look === "cap" ? <path d="M44 22 h32 l-3 7 H47 Z" fill="#243044" {...line} /> : null}
                      {!costume && look === "cat" ? (
                        <g>
                          <path d="M46 28 L40 16 L54 26 Z" fill={skin} {...line} />
                          <path d="M74 28 L80 16 L66 26 Z" fill={skin} {...line} />
                        </g>
                      ) : null}
                      <ToonCostume costume={costume} shirt={shirt} where="hat" />
                    </>
                  )}
                  <ToonFace face={face} edge={edge} />
                  <ToonCostume costume={costume} shirt={shirt} where="face" />
                  <g className="doll-blink" opacity="0">
                    <path d="M50 34 Q54 36.5 58 34" fill="none" stroke={edge} strokeWidth="1.8" strokeLinecap="round" />
                    <path d="M62 34 Q66 36.5 70 34" fill="none" stroke={edge} strokeWidth="1.8" strokeLinecap="round" />
                  </g>
                </g>
              </g>
            </g>
          )}
        </Hinge>
      )}
    </g>
    </g>
    </g>
    </g>
    </g>
  );
}

function PartBody({
  spec,
  ink,
  fade,
  face,
  marks,
  stance = "ok",
  wear,
  joints = "1.5",
  style = "",
}: {
  spec: FigureSpec;
  ink: (id: BodyPartId) => string;
  fade: (id: BodyPartId) => number;
  face: number;
  marks?: PartMarks;
  stance?: "ok" | "hurt" | "down";
  wear?: WearMap;
  joints?: "1.5" | "2.0";
  style?: string;
}) {
  const liveMarks = marks ?? { head: "ok", torso: "ok", lhand: "ok", rhand: "ok", lfoot: "ok", rfoot: "ok" };
  if (spec.kind === "toon") {
    return (
      <ToonDoll
        marks={liveMarks}
        face={face}
        look={spec.toon ?? "plain"}
        skin={spec.skin}
        shirt={spec.shirt}
        costume={spec.costume}
        stance={stance === "hurt" || stance === "down" ? stance : "ok"}
        wear={wear}
        joints={joints}
        style={style}
      />
    );
  }
  if (spec.pose) return <PoseDoll pose={spec.pose} ink={ink} fade={fade} face={face} marks={liveMarks} />;
  const bodyY = 48;
  const bodyX = 60 - spec.body / 2;
  const showFace = spec.kind !== "mech" && spec.kind !== "pixel";
  if (spec.kind === "ink") {
    return (
      <g>
        <path d="M42 20c10 8 8 24 4 36" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" opacity="0.4" />
        <path d="M76 14c2 16-2 28-6 38" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.35" />
        <path d="M40 36c8-20 32-22 40-2 4 12-2 22-10 24-6 8-18 8-24 0-8-2-12-12-6-22z" fill={ink("head")} opacity={fade("head")} />
        <path d="M54 52c-4 22 0 40 6 52" fill="none" stroke={ink("torso")} strokeWidth="18" strokeLinecap="round" opacity={fade("torso")} />
        <path d="M50 60C32 74 22 90 18 100" fill="none" stroke={ink("rhand")} strokeWidth="6" strokeLinecap="round" opacity={fade("rhand")} />
        <path d="M70 60C88 74 98 90 102 100" fill="none" stroke={ink("lhand")} strokeWidth="6" strokeLinecap="round" opacity={fade("lhand")} />
        <path d="M52 100C44 116 38 132 34 146" fill="none" stroke={ink("rfoot")} strokeWidth="7" strokeLinecap="round" opacity={fade("rfoot")} />
        <path d="M68 100C76 116 84 132 88 146" fill="none" stroke={ink("lfoot")} strokeWidth="7" strokeLinecap="round" opacity={fade("lfoot")} />
        <FaceMarks face={face} r={12} />
      </g>
    );
  }
  if (spec.kind === "paper") {
    return (
      <g>
        <polygon points="28,46 18,150 102,150 92,46" fill="currentColor" opacity="0.16" />
        <polygon points="60,10 80,30 74,44 46,44 40,30" fill={ink("head")} opacity={fade("head")} />
        <polygon points="44,48 76,48 84,102 36,102" fill={ink("torso")} opacity={fade("torso")} />
        <polygon points="44,52 22,98 30,100 48,62" fill={ink("rhand")} opacity={fade("rhand")} />
        <polygon points="76,52 98,98 90,100 72,62" fill={ink("lhand")} opacity={fade("lhand")} />
        <polygon points="46,100 38,146 52,146 58,100" fill={ink("rfoot")} opacity={fade("rfoot")} />
        <polygon points="74,100 82,146 68,146 62,100" fill={ink("lfoot")} opacity={fade("lfoot")} />
        <FaceMarks face={face} r={11} />
      </g>
    );
  }
  if (spec.kind === "chibi") {
    return (
      <g>
        <circle cx="60" cy="40" r="26" fill={ink("head")} opacity={fade("head")} />
        <ellipse cx="60" cy="82" rx="16" ry="13" fill={ink("torso")} opacity={fade("torso")} />
        <ellipse cx="34" cy="84" rx="9" ry="6" fill={ink("rhand")} opacity={fade("rhand")} />
        <ellipse cx="86" cy="84" rx="9" ry="6" fill={ink("lhand")} opacity={fade("lhand")} />
        <ellipse cx="50" cy="112" rx="9" ry="6" fill={ink("rfoot")} opacity={fade("rfoot")} />
        <ellipse cx="70" cy="112" rx="9" ry="6" fill={ink("lfoot")} opacity={fade("lfoot")} />
        <FaceMarks face={face} r={16} />
      </g>
    );
  }
  if (spec.kind === "gothic") {
    return (
      <g>
        <path d="M60 4l20 34H40z" fill="currentColor" opacity="0.82" />
        <path d="M34 44h52l16 108H18z" fill="currentColor" opacity="0.22" />
        <circle cx="60" cy="34" r="11" fill={ink("head")} opacity={fade("head")} />
        <path d="M50 48h20l4 40H46z" fill={ink("torso")} opacity={fade("torso")} />
        <path d="M48 54 24 96" fill="none" stroke={ink("rhand")} strokeWidth="3.5" strokeLinecap="round" opacity={fade("rhand")} />
        <path d="M72 54 96 96" fill="none" stroke={ink("lhand")} strokeWidth="3.5" strokeLinecap="round" opacity={fade("lhand")} />
        <path d="M54 96 46 148" fill="none" stroke={ink("rfoot")} strokeWidth="5" strokeLinecap="round" opacity={fade("rfoot")} />
        <path d="M66 96 74 148" fill="none" stroke={ink("lfoot")} strokeWidth="5" strokeLinecap="round" opacity={fade("lfoot")} />
        <FaceMarks face={face} r={9} />
      </g>
    );
  }
  if (spec.kind === "mech") {
    return (
      <g>
        <rect x="44" y="12" width="32" height="24" rx="2" fill={ink("head")} opacity={fade("head")} />
        <rect x="50" y="22" width="20" height="5" fill="currentColor" opacity="0.55" />
        <rect x="40" y="40" width="40" height="44" fill={ink("torso")} opacity={fade("torso")} />
        <path d="M48 52h24M46 68h28" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.45" />
        <rect x="16" y="44" width="22" height="10" fill={ink("rhand")} opacity={fade("rhand")} />
        <rect x="18" y="56" width="12" height="26" fill={ink("rhand")} opacity={fade("rhand")} />
        <rect x="82" y="44" width="22" height="10" fill={ink("lhand")} opacity={fade("lhand")} />
        <rect x="90" y="56" width="12" height="26" fill={ink("lhand")} opacity={fade("lhand")} />
        <rect x="44" y="86" width="14" height="42" fill={ink("rfoot")} opacity={fade("rfoot")} />
        <rect x="62" y="86" width="14" height="42" fill={ink("lfoot")} opacity={fade("lfoot")} />
      </g>
    );
  }
  if (spec.kind === "wash") {
    return (
      <g>
        <ellipse cx="58" cy="30" rx="20" ry="16" fill={ink("head")} opacity={fade("head") * 0.55} />
        <ellipse cx="66" cy="34" rx="14" ry="12" fill={ink("head")} opacity={fade("head") * 0.4} />
        <ellipse cx="60" cy="78" rx="22" ry="28" fill={ink("torso")} opacity={fade("torso") * 0.5} />
        <ellipse cx="30" cy="86" rx="12" ry="8" fill={ink("rhand")} opacity={fade("rhand") * 0.6} />
        <ellipse cx="90" cy="84" rx="12" ry="8" fill={ink("lhand")} opacity={fade("lhand") * 0.6} />
        <ellipse cx="46" cy="124" rx="10" ry="18" fill={ink("rfoot")} opacity={fade("rfoot") * 0.55} />
        <ellipse cx="74" cy="126" rx="10" ry="18" fill={ink("lfoot")} opacity={fade("lfoot") * 0.55} />
        <FaceMarks face={face} r={12} />
      </g>
    );
  }
  if (spec.kind === "line") {
    return (
      <g fill="none" strokeLinecap="round">
        {spec.hair ? <path d="M46 30c2 18 6 28 14 30 8-2 12-12 14-30" stroke="currentColor" strokeWidth="1.4" opacity="0.7" /> : null}
        <circle cx="60" cy="28" r={spec.head} stroke={ink("head")} strokeWidth="1.6" opacity={fade("head")} />
        <rect x={bodyX} y={bodyY} width={spec.body} height={spec.tall} rx="10" stroke={ink("torso")} strokeWidth="1.6" opacity={fade("torso")} />
        <path d={`M${bodyX} ${bodyY + 8} L 22 90`} stroke={ink("rhand")} strokeWidth="1.6" opacity={fade("rhand")} />
        <circle cx="22" cy="90" r="5" stroke={ink("rhand")} strokeWidth="1.6" opacity={fade("rhand")} />
        <path d={`M${bodyX + spec.body} ${bodyY + 8} L 98 90`} stroke={ink("lhand")} strokeWidth="1.6" opacity={fade("lhand")} />
        <circle cx="98" cy="90" r="5" stroke={ink("lhand")} strokeWidth="1.6" opacity={fade("lhand")} />
        <path d="M54 86c-2 16-6 32-10 46" stroke={ink("rfoot")} strokeWidth="1.6" opacity={fade("rfoot")} />
        <ellipse cx="42" cy="136" rx="8" ry="4.5" stroke={ink("rfoot")} strokeWidth="1.6" opacity={fade("rfoot")} />
        <path d="M66 86c2 16 6 32 10 46" stroke={ink("lfoot")} strokeWidth="1.6" opacity={fade("lfoot")} />
        <ellipse cx="78" cy="136" rx="8" ry="4.5" stroke={ink("lfoot")} strokeWidth="1.6" opacity={fade("lfoot")} />
        <FaceMarks face={face} r={spec.head} />
      </g>
    );
  }
  if (spec.kind === "pixel") {
    return (
      <g>
        <rect x="48" y="12" width="24" height="8" fill={ink("head")} opacity={fade("head")} />
        <rect x="44" y="20" width="32" height="16" fill={ink("head")} opacity={fade("head")} />
        <rect x="52" y="24" width="4" height="4" fill="currentColor" />
        <rect x="68" y="24" width="4" height="4" fill="currentColor" />
        <rect x="44" y="40" width="32" height="36" fill={ink("torso")} opacity={fade("torso")} />
        <rect x="20" y="44" width="20" height="8" fill={ink("rhand")} opacity={fade("rhand")} />
        <rect x="16" y="52" width="12" height="20" fill={ink("rhand")} opacity={fade("rhand")} />
        <rect x="80" y="44" width="20" height="8" fill={ink("lhand")} opacity={fade("lhand")} />
        <rect x="92" y="52" width="12" height="20" fill={ink("lhand")} opacity={fade("lhand")} />
        <rect x="48" y="76" width="12" height="40" fill={ink("rfoot")} opacity={fade("rfoot")} />
        <rect x="64" y="76" width="12" height="40" fill={ink("lfoot")} opacity={fade("lfoot")} />
      </g>
    );
  }
  return (
    <g>
      {spec.cape ? <path d="M40 52c-14 18-16 48-8 78h56c8-30 6-60-8-78" fill="currentColor" opacity="0.18" /> : null}
      <circle cx="60" cy="28" r={spec.head} fill={ink("head")} opacity={fade("head")} />
      {spec.hair ? <path d="M46 30c2 18 6 28 14 30 8-2 12-12 14-30" fill="currentColor" opacity="0.35" /> : null}
      {spec.hat ? <path d="M42 22h36l-4 8H48z" fill="currentColor" opacity="0.8" /> : null}
      {showFace ? <FaceMarks face={face} r={spec.head} /> : null}
      <rect x={bodyX} y={bodyY} width={spec.body} height={spec.tall} rx="10" fill={ink("torso")} opacity={fade("torso")} />
      {spec.armor ? <path d="M50 58h20l-2 16H52z" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.7" /> : null}
      <path d={`M${bodyX} ${bodyY + 8} L 22 90`} fill="none" stroke={ink("rhand")} strokeWidth={Math.min(9, spec.arm)} strokeLinecap="round" opacity={fade("rhand")} />
      <circle cx="22" cy="90" r="5" fill={ink("rhand")} opacity={fade("rhand")} />
      <path d={`M${bodyX + spec.body} ${bodyY + 8} L 98 90`} fill="none" stroke={ink("lhand")} strokeWidth={Math.min(9, spec.arm)} strokeLinecap="round" opacity={fade("lhand")} />
      <circle cx="98" cy="90" r="5" fill={ink("lhand")} opacity={fade("lhand")} />
      <path d="M54 86c-2 16-6 32-10 46" fill="none" stroke={ink("rfoot")} strokeWidth="8" strokeLinecap="round" opacity={fade("rfoot")} />
      <ellipse cx="42" cy="136" rx="8" ry="4.5" fill={ink("rfoot")} opacity={fade("rfoot")} />
      <path d="M66 86c2 16 6 32 10 46" fill="none" stroke={ink("lfoot")} strokeWidth="8" strokeLinecap="round" opacity={fade("lfoot")} />
      <ellipse cx="78" cy="136" rx="8" ry="4.5" fill={ink("lfoot")} opacity={fade("lfoot")} />
    </g>
  );
}

function dollIdleClass(idles?: string[]) {
  if (!idles?.length) return "";
  return ["doll-idle", ...idles.map((id) => `idle-${id}`)].join(" ");
}

export function FigurePreview({
  index,
  className,
  idles,
  stance = "ok",
  joints = "1.5",
}: {
  index: number;
  className?: string;
  idles?: string[];
  stance?: "ok" | "hurt" | "down";
  joints?: "1.5" | "2.0";
}) {
  const spec = HP_FIGURES[index] ?? HP_FIGURES[0]!;
  const ink = () => "currentColor";
  const fade = () => 1;
  return (
    <svg viewBox="0 0 120 160" className={`${dollIdleClass(idles)} stance-${stance} ${joints === "2.0" ? "joints-20" : "joints-15"} ${className ?? ""}`} aria-hidden>
      <PartBody spec={spec} ink={ink} fade={fade} face={0} stance={stance} joints={joints} />
    </svg>
  );
}

export function BodyHp({
  hp,
  parts,
  armor = 0,
  figure = 0,
  face = null,
  hurtNote = "",
  crippleNote = "",
  locked,
  editing,
  onChange,
  onMaxChange,
  onFigure,
  onFace,
  figureOpen,
  figureAllow,
  caps: givenCaps,
  idles,
  joints = "1.5",
  dances,
  dance = "",
  onDance,
  stress,
  fxHp = true,
  fxStress = true,
  traits,
  lines,
  name = "",
  rank = "",
  canEdit = false,
  onLines,
  lookOn = false,
  dollStyle = "",
  onDollStyle,
  portrait: _portrait = "",
  ownedLooks = [],
  blockedLooks = [],
  parallelTotal,
  shieldDurability,
  partAp,
  selectedPart,
  damagePanel,
  onMinus,
  onPlus,
}: {
  hp: Resource;
  parts?: BodyParts;
  armor?: number;
  figure?: number;
  face?: number | null;
  hurtNote?: string;
  crippleNote?: string;
  locked: boolean;
  editing: boolean;
  onChange: (parts: BodyParts, current: number, marks: PartMarks) => void;
  onMaxChange?: (max: number) => void;
  onFigure?: (figure: number) => void;
  onFace?: (face: number | null) => void;
  figureOpen?: (index: number) => boolean;
  figureAllow?: (index: number) => boolean;
  caps?: BodyParts;
  idles?: string[];
  joints?: "1.5" | "2.0";
  dances?: string[];
  dance?: string;
  onDance?: (id: string) => void;
  stress?: { current: number; max: number };
  fxHp?: boolean;
  fxStress?: boolean;
  traits?: string[];
  lines?: string[];
  name?: string;
  rank?: string;
  canEdit?: boolean;
  onLines?: (lines: string[]) => void;
  lookOn?: boolean;
  dollStyle?: string;
  onDollStyle?: (style: string) => void;
  portrait?: string;
  ownedLooks?: string[];
  blockedLooks?: string[];
  parallelTotal?: { current: number; max: number };
  shieldDurability?: string;
  partAp?: Partial<Record<BodyPartId, number>>;
  selectedPart?: BodyPartId | null;
  damagePanel?: ReactNode;
  onMinus?: (id: BodyPartId) => void;
  onPlus?: (id: BodyPartId) => void;
}) {
  const caps = givenCaps ?? partMaxes(hp.max);
  const pool = sumParts(caps);
  const shown = parallelTotal
    ? Object.fromEntries(PART_IDS.map((id) => [id, Math.min(caps[id], Math.max(0, Math.round(parts?.[id] ?? caps[id])))])) as BodyParts
    : givenCaps
      ? alignToCaps(parts, hp.current, caps)
      : alignParts(parts, hp.current, hp.max);
  const live = normalizeMarks(
    Object.fromEntries(PART_IDS.map((id) => [id, markForPart(id, shown[id], caps[id])])),
  );
  const [pending, setPending] = useState(figure);
  useEffect(() => {
    setPending(figure);
  }, [figure]);
  const fig = HP_FIGURES[Math.min(HP_FIGURES.length - 1, Math.max(0, pending))] ?? HP_FIGURES[0];
  const manual = face != null && face >= 0 && face <= 9;
  const drawn = manual ? face : autoFace(live);
  const pair = facesForTraits(traits);
  const [faceSlot, setFaceSlot] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [danceOpen, setDanceOpen] = useState(false);
  const [wearOpen, setWearOpen] = useState(false);
  const starRef = useRef<HTMLButtonElement>(null);
  const wardrobe = useQuery({
    queryKey: ["wardrobe"],
    queryFn: () => listWardrobeFn(),
    enabled: Boolean(lookOn && (wearOpen || dollStyle)),
  });
  const owned = new Set(ownedLooks);
  const blocked = new Set(blockedLooks);
  const wearRows = (wardrobe.data ?? []).filter((row: WardrobeCard) => {
    if (row.kind !== "髮型" && row.kind !== "帽子") return false;
    if (row.listed === false) return false;
    if (blocked.has(row.id)) return false;
    if (unlockKind(row.unlock) === "basic") return true;
    return owned.has(row.id);
  });
  const hairRows = wearRows.filter((row) => row.kind === "髮型");
  const hatRows = wearRows.filter((row) => row.kind === "帽子");
  const [draft, setDraft] = useState(["", "", ""]);
  const cursor = useRef(0);

  function spokenLines() {
    const rows = (lines ?? []).map((row) => row.trim()).filter((row) => row && row !== "還未想好說什麼").slice(0, 3);
    if (rows.length) return rows;
    const who = name.trim() || "某某";
    const layer = rank.trim() || "市民";
    return [`你好，我的名字是${who}`, `我是一個${layer}`, "（按左上角設定對白）"].map((row) => Array.from(row).slice(0, 20).join(""));
  }

  function speak() {
    const rows = spokenLines();
    const next = cursor.current % rows.length;
    cursor.current = next + 1;
    setBubble(rows[next] ?? null);
  }

  function openTalk() {
    const rows = spokenLines();
    setDraft([rows[0] ?? "", rows[1] ?? "", rows[2] ?? ""]);
    setEditOpen(true);
  }

  function saveTalk() {
    onLines?.(
      draft
        .map((row) => Array.from(row.trim()).slice(0, 20).join(""))
        .filter(Boolean)
        .slice(0, 3),
    );
    setEditOpen(false);
  }

  function bump(id: BodyPartId, delta: number) {
    if (locked) return;
    const cap = caps[id];
    const nextValue = Math.min(cap, Math.max(0, shown[id] + delta));
    if (nextValue === shown[id]) return;
    const next = { ...shown, [id]: nextValue };
    const nextMarks = normalizeMarks(
      Object.fromEntries(PART_IDS.map((part) => [part, markForPart(part, next[part], caps[part])])),
    );
    onChange(next, sumParts(next), nextMarks);
  }

  function ink(id: BodyPartId) {
    if (live[id] === "crippled") return "#b4232a";
    if (live[id] === "hurt") return "#e0b43a";
    return "currentColor";
  }
  function fade(id: BodyPartId) {
    if (live[id] === "hurt" || live[id] === "crippled") return 0.95;
    const ratio = caps[id] > 0 ? shown[id] / caps[id] : 0;
    return 0.28 + ratio * 0.72;
  }

  const openList = DOLL_DANCES.filter((item) => (dances ?? DOLL_DANCES.map((row) => row.id)).includes(item.id));
  const danceOn = openList.some((item) => item.id === dance) ? dance : "";
  const playing = danceOn ? [danceOn] : idles;
  const wear = fxHp ? wearOf(shown, caps) : wearOf(caps, caps);
  const hpRatio = parallelTotal
    ? parallelTotal.max > 0 ? parallelTotal.current / parallelTotal.max : 1
    : pool > 0 ? sumParts(shown) / pool : 1;
  const stance = !fxHp ? "ok" : hpRatio <= 0 ? "down" : hpRatio <= 0.5 ? "hurt" : "ok";
  const stressMax = Math.max(0, Math.round(stress?.max ?? 0));
  const stressNow = Math.max(0, Math.round(stress?.current ?? 0));
  const stressTier = fxStress && stressMax >= 1 ? Math.min(4, stressMax) : 0;
  const stressZero = fxStress && stressMax === 0 && stressNow === 0;
  const shownFace = stressZero ? 10 : pair[faceSlot] ?? pair[0];
  useEffect(() => {
    if (!bubble) return;
    const id = window.setTimeout(() => setBubble(null), 3200);
    return () => window.clearTimeout(id);
  }, [bubble]);

  return (
    <div className="slip">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-wide text-muted">{parallelTotal ? "生命" : "生命 · 部位"}</span>
        <span className="flex items-center gap-3 font-serif text-xl tabular-nums leading-none">
          {parallelTotal ? (
            shieldDurability && <span className="font-sans text-xs font-normal text-muted">{shieldDurability}</span>
          ) : <span className="text-base" title="護甲">🛡️ {armor}</span>}
          <span>
            {parallelTotal ? parallelTotal.current : sumParts(shown)}
            <span className="text-sm text-subtle">/{parallelTotal ? parallelTotal.max : pool}</span>
          </span>
        </span>
      </div>
      <div className="grid grid-cols-[8.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
        <div className="relative col-start-1 row-start-1 self-stretch" style={{ gridRowEnd: selectedPart ? "span 5" : "span 6" }}>
        <div
          className={`doll-stage flex h-full flex-col self-stretch overflow-hidden rounded-[var(--radius-sm)] px-1 pb-1 pt-1 ${stressTier ? `stress-max-${stressTier}` : ""}`}
          style={{ background: "#c4baae", color: "#2a221c", ["--stress" as string]: stressTier ? "1" : "0" }}
        >
          {bubble ? (
            <div className="talk-bubble" role="status">
              {bubble}
            </div>
          ) : null}
          {canEdit && onDance && openList.length ? (
            <button
              type="button"
              aria-label="選擇舞蹈"
              onClick={() => {
                setEditOpen(false);
                setDanceOpen((open) => !open);
              }}
              style={{ position: "absolute", right: 4, top: 4, zIndex: 5 }}
              className="flex size-6 items-center justify-center rounded-full bg-white/90 text-[#1c1916]"
            >
              <Music2 className="size-3.5" />
            </button>
          ) : null}
          {lookOn && canEdit && onDollStyle && dollStyle ? (
            <button
              type="button"
              aria-label="關掉髮型和帽子"
              onClick={() => onDollStyle("")}
              style={{ position: "absolute", right: 4, bottom: 32, zIndex: 5 }}
              className="flex size-6 items-center justify-center rounded-full bg-white/90 text-[#1c1916]"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
          {lookOn && canEdit && onDollStyle ? (
            <button
              ref={starRef}
              type="button"
              aria-label="換成髮型或帽子"
              onClick={() => {
                setEditOpen(false);
                setDanceOpen(false);
                setWearOpen((open) => !open);
              }}
              style={{ position: "absolute", right: 4, bottom: 4, zIndex: 5 }}
              className="flex size-6 items-center justify-center rounded-full bg-white/90 text-[#1c1916]"
            >
              <Sparkles className="size-3.5" />
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              aria-label="設定對話"
              onClick={() => {
                setDanceOpen(false);
                openTalk();
              }}
              style={{ position: "absolute", left: 4, top: 4, zIndex: 5 }}
              className="flex size-6 items-center justify-center rounded-full bg-white/90 text-[#1c1916]"
            >
              <MessageSquare className="size-3.5" />
            </button>
          ) : null}
          <svg
            viewBox="0 0 120 160"
            className={`${dollIdleClass(playing)} ${joints === "2.0" ? "joints-20" : "joints-15"} stance-${stance} ${stance !== "ok" ? "stance-drawn" : ""} min-h-0 w-full flex-1 overflow-visible cursor-pointer`}
            role="button"
            aria-label="說話"
            onClick={speak}
          >
            <PartBody spec={fig} ink={ink} fade={fade} face={shownFace} marks={live} stance={stance} wear={wear} joints={joints} style={dollStyle} />
          </svg>
          <button
            type="button"
            disabled={stressZero}
            onClick={() => setFaceSlot((slot) => (slot === 0 ? 1 : 0))}
            className="shrink-0 text-center text-xs font-medium leading-tight disabled:opacity-80"
            style={{
              color: "#1c1916",
              textShadow: "0 0 2px #fff, 1px 0 0 #fff, -1px 0 0 #fff, 0 1px 0 #fff, 0 -1px 0 #fff, 1px 1px 0 #fff, -1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff",
            }}
          >
            {stressZero ? "猙獰恐怖" : FIGURE_FACES[shownFace] ?? FIGURE_FACES[0]}
          </button>
          {wearOpen && onDollStyle && typeof document !== "undefined"
            ? createPortal(
                <div className="fixed inset-0 z-50" onClick={() => setWearOpen(false)}>
                  <div
                    role="dialog"
                    aria-label="換成髮型或帽子"
                    onClick={(event) => event.stopPropagation()}
                    style={{
                      position: "fixed",
                      right: Math.max(8, window.innerWidth - (starRef.current?.getBoundingClientRect().right ?? 48)),
                      bottom: Math.max(8, window.innerHeight - (starRef.current?.getBoundingClientRect().top ?? 80) + 8),
                      width: "10.5rem",
                    }}
                    className="max-h-72 overflow-y-auto rounded-[var(--radius-sm)] bg-[#f4efe4] p-2 text-[#1c1916] shadow-lg"
                  >
                    <p className="px-1 text-xs">換成什麼？</p>
                    <button
                      type="button"
                      onClick={() => {
                        onDollStyle("");
                        setWearOpen(false);
                      }}
                      className={`mt-1 h-8 w-full rounded-[var(--radius-xs)] text-xs ${dollStyle ? "bg-white" : "bg-[#1c1916] text-white"}`}
                    >
                      原本
                    </button>
                    <p className="mt-2 px-1 text-[11px]">髮型</p>
                    {wardrobe.isPending ? <p className="px-1 text-[11px]">正在讀取…</p> : null}
                    {hairRows.map((row) => {
                      const id = `hair:${row.name}`;
                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => {
                            onDollStyle(id);
                            setWearOpen(false);
                          }}
                          className={`mt-1 h-8 w-full rounded-[var(--radius-xs)] text-xs ${dollStyle === id ? "bg-[#1c1916] text-white" : "bg-white"}`}
                        >
                          {row.name}
                        </button>
                      );
                    })}
                    {!wardrobe.isPending && hairRows.length === 0 ? <p className="px-1 text-[11px]">還沒有解鎖的髮型</p> : null}
                    <p className="mt-2 px-1 text-[11px]">帽子</p>
                    {hatRows.map((row) => {
                      const id = `hat:${row.name}`;
                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => {
                            onDollStyle(id);
                            setWearOpen(false);
                          }}
                          className={`mt-1 h-8 w-full rounded-[var(--radius-xs)] text-xs ${dollStyle === id ? "bg-[#1c1916] text-white" : "bg-white"}`}
                        >
                          {row.name}
                        </button>
                      );
                    })}
                    {!wardrobe.isPending && hatRows.length === 0 ? <p className="px-1 text-[11px]">還沒有解鎖的帽子</p> : null}
                  </div>
                </div>,
                document.body,
              )
            : null}
          {danceOpen && typeof document !== "undefined"
            ? createPortal(
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6"
                  onClick={() => setDanceOpen(false)}
                >
                  <div
                    role="dialog"
                    aria-label="選擇舞蹈"
                    onClick={(event) => event.stopPropagation()}
                    className="grid max-h-[70vh] w-full max-w-xs grid-cols-2 gap-2 overflow-y-auto rounded-[var(--radius-sm)] bg-[#f4efe4] p-3 text-[#1c1916] shadow-lg"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onDance?.("");
                        setDanceOpen(false);
                      }}
                      className={`col-span-2 h-11 rounded-[var(--radius-xs)] text-sm ${danceOn ? "bg-white" : "bg-[#1c1916] text-white"}`}
                    >
                      不跳
                    </button>
                    {openList.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onDance?.(item.id);
                          setDanceOpen(false);
                        }}
                        className={`h-11 rounded-[var(--radius-xs)] text-sm ${danceOn === item.id ? "bg-[#1c1916] text-white" : "bg-white"}`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>,
                document.body,
              )
            : null}
          {editOpen ? (
            <div className="absolute inset-0 z-20 flex flex-col gap-1 overflow-y-auto bg-[#f4efe4] p-1 text-[#1c1916]">
              <p className="text-[10px] leading-tight">最多 3 句，每句 20 個字。</p>
              {draft.map((row, index) => (
                <input
                  key={index}
                  value={row}
                  maxLength={20}
                  placeholder={`第 ${index + 1} 句`}
                  onChange={(event) =>
                    setDraft((current) => current.map((item, at) => (at === index ? Array.from(event.target.value).slice(0, 10).join("") : item)))
                  }
                  className="h-7 w-full rounded-[var(--radius-xs)] border border-[#2a221c]/30 bg-white px-1 text-xs"
                />
              ))}
              <button type="button" onClick={saveTalk} className="h-7 rounded-[var(--radius-xs)] bg-[#1c1916] text-xs text-white">
                完成
              </button>
            </div>
          ) : null}
        </div>
        </div>
        {PART_IDS.filter((id) => id !== selectedPart).map((id, index) => (
            <div key={id} className="col-start-2 flex items-center gap-1" style={{ gridRow: index + 1 }}>
              <span
                className="w-8 shrink-0 text-xs"
                style={{ color: live[id] === "crippled" ? "#b4232a" : live[id] === "hurt" ? "#a88420" : undefined }}
              >
                <GmLine id={`part.${id}`} fallback={PART_LABEL[id]} className="w-8 shrink-0 text-xs" />
              </span>
              <button
                type="button"
                aria-label={`減少${PART_LABEL[id]}`}
                aria-expanded={onMinus ? false : undefined}
                disabled={locked || (!onMinus && shown[id] <= 0)}
                onClick={() => (onMinus ? onMinus(id) : bump(id, -1))}
                className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] bg-surface disabled:text-subtle"
              >
                <Minus className="size-3.5" />
              </button>
              <span className="min-w-10 text-center font-serif text-sm tabular-nums leading-none">
                {shown[id]}
                <span className="text-[10px] text-subtle">/{caps[id]}</span>
                {partAp ? <span className="ml-1 text-[10px] text-muted">AP{partAp[id] ?? 0}</span> : null}
              </span>
              <button
                type="button"
                aria-label={`增加${PART_LABEL[id]}`}
                disabled={locked || shown[id] >= caps[id]}
                onClick={() => (onPlus ? onPlus(id) : bump(id, 1))}
                className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] bg-surface disabled:text-subtle"
              >
                <Plus className="size-3.5" />
              </button>
            </div>
        ))}
      </div>
      {damagePanel}
      {onFigure && HP_FIGURES.filter((_, index) => (figureOpen ? figureOpen(index) : figureListed(index))).length > 1 ? (
        <div className="mt-2 w-[8.25rem]">
          <div className="flex gap-0.5 overflow-x-auto pb-1">
            {HP_FIGURES.map((item, index) => {
              const open = figureOpen ? figureOpen(index) : figureListed(index);
              if (!open) return null;
              return (
              <button
                key={item.label}
                type="button"
                aria-label={item.label}
                title={item.label}
                onClick={() => {
                  setPending(index);
                  onFigure(index);
                }}
                className={
                  index === figure
                    ? "w-7 shrink-0 rounded-[2px] border border-fg bg-elevated py-0.5"
                    : "w-7 shrink-0 rounded-[2px] border border-transparent py-0.5 text-muted"
                }
              >
                <FigurePreview index={index} joints={joints} className="mx-auto h-7 w-5" />
              </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {editing && onMaxChange && !locked && !givenCaps ? (
        <label className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
          上限
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            aria-label="生命上限"
            value={hp.max}
            onChange={(event) => {
              const n = Number.parseInt(event.target.value, 10);
              if (!Number.isFinite(n)) return;
              onMaxChange(Math.max(0, Math.min(99, n)));
            }}
            className="h-11 w-20 rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-center text-base tabular-nums"
          />
        </label>
      ) : null}
      {locked ? <p className="mt-2 text-xs text-subtle">登入自己的角色才能改</p> : null}
    </div>
  );
}

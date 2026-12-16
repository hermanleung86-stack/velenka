export const DRESS_FX = [
  { id: "rain", label: "下雨" },
  { id: "snow", label: "雪花" },
  { id: "ice", label: "冰封" },
  { id: "wind", label: "大風" },
  { id: "spot", label: "射燈" },
  { id: "stars", label: "星星" },
  { id: "petals", label: "花" },
  { id: "bolt", label: "雷電" },
  { id: "cute", label: "可愛" },
  { id: "mist", label: "薄霧" },
] as const;

export type DressFxId = (typeof DRESS_FX)[number]["id"];

export function dressFxId(value: unknown): DressFxId | "" {
  const id = String(value ?? "");
  return DRESS_FX.some((row) => row.id === id) ? (id as DressFxId) : "";
}

export function DressFx({ id }: { id?: string }) {
  const fx = dressFxId(id);
  if (!fx) return null;
  return (
    <span className={`dress-fx is-${fx}`} aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

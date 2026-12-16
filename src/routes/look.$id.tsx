import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LookBoard } from "@/components/character/look-board";
import { uploadCutoutFn } from "@/lib/sheet/cutout";
import { loadCharacterFn } from "@/lib/sheet/server";

export const Route = createFileRoute("/look/$id")({
  component: LookPage,
});

function LookPage() {
  const { id } = Route.useParams();
  const character = useQuery({
    queryKey: ["look-character", id],
    queryFn: () => loadCharacterFn({ data: { id } }),
  });
  const back = () => {
    window.location.href = `/card.html?v=52&id=${encodeURIComponent(id)}`;
  };
  if (!character.data) return <p className="p-6 text-sm text-muted">正在打開更衣室…</p>;
  const save = (kind: "zoom" | "body") => async (dataUrl: string) => {
    await uploadCutoutFn({ data: { id, kind, dataUrl } });
  };
  return (
    <LookBoard
      character={character.data}
      onZoom={save("zoom")}
      onBody={save("body")}
      onChange={() => undefined}
      onClose={back}
    />
  );
}

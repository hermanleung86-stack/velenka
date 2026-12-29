import { createFileRoute } from "@tanstack/react-router";
import { DressingRoom } from "@/components/character/dressing-room";

export const Route = createFileRoute("/look/$id")({
  component: LookPage,
});

function LookPage() {
  const { id } = Route.useParams();
  return (
    <DressingRoom
      id={id}
      onClose={() => {
        window.location.href = `/card.html?v=66&id=${encodeURIComponent(id)}`;
      }}
    />
  );
}

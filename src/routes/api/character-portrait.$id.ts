import { createFileRoute } from "@tanstack/react-router";
import { serveCharacterPortrait } from "@/lib/sheet/enemy-image";

export const Route = createFileRoute("/api/character-portrait/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => serveCharacterPortrait(params.id),
    },
  },
});

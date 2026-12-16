import { createFileRoute } from "@tanstack/react-router";
import { serveEnemyPortrait } from "@/lib/sheet/enemy-image";

export const Route = createFileRoute("/api/enemy-portrait/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => serveEnemyPortrait(params.id),
    },
  },
});

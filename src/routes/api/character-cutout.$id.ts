import { createFileRoute } from "@tanstack/react-router";
import { serveCharacterCutout } from "@/lib/sheet/portrait-db";

export const Route = createFileRoute("/api/character-cutout/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const kind = new URL(request.url).searchParams.get("kind") || "zoom";
        return serveCharacterCutout(params.id, kind);
      },
    },
  },
});

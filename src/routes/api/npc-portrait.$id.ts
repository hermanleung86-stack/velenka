import { createFileRoute } from "@tanstack/react-router";
import { loadNpcFigure, loadNpcPortrait } from "@/lib/sheet/npc-db";

export const Route = createFileRoute("/api/npc-portrait/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const kind = new URL(request.url).searchParams.get("kind");
        const image =
          kind === "body" || kind === "zoom" ? await loadNpcFigure(params.id, kind) : await loadNpcPortrait(params.id);
        if (!image) return new Response("not found", { status: 404 });
        const bytes = Uint8Array.from(image.bytes);
        return new Response(bytes.buffer, {
          headers: {
            "content-type": image.type,
            "cache-control": "public, max-age=86400",
          },
        });
      },
    },
  },
});

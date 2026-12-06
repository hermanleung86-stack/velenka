import { createFileRoute } from "@tanstack/react-router";
import { loadOriginalFromDb } from "@/lib/sheet/portrait-db";

export const Route = createFileRoute("/api/character-original/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const image = await loadOriginalFromDb(params.id);
        if (!image) return new Response("not found", { status: 404 });
        return new Response(Buffer.from(image.bytes), {
          headers: {
            "content-type": image.type,
            "cache-control": "public, max-age=86400",
          },
        });
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { listCharacterLooks, loadCharacterLook } from "@/lib/sheet/portrait-db";

export const Route = createFileRoute("/api/character-look/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const look = new URL(request.url).searchParams.get("look") || "";
        if (!look) {
          const looks = await listCharacterLooks(decodeURIComponent(params.id)).catch(() => []);
          return Response.json({ looks });
        }
        const image = await loadCharacterLook(params.id, look);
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

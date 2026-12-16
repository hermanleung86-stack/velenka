import { createFileRoute } from "@tanstack/react-router";
import { loadWardrobeImage } from "@/lib/sheet/wardrobe";

export const Route = createFileRoute("/api/wardrobe/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const icon = new URL(request.url).searchParams.get("icon") === "1";
        const image = await loadWardrobeImage(params.id, icon);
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

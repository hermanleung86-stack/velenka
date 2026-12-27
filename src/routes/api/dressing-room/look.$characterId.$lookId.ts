import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/dressing-room/look/$characterId/$lookId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const part = new URL(request.url).searchParams.get("part") === "closeup" ? "closeup" : "body";
        const { readDressingImage } = await import("@/lib/sheet/dressing-room.server");
        const image = await readDressingImage(params.characterId, params.lookId, part);
        if (!image) return new Response("not found", { status: 404 });
        return new Response(image.bytes, {
          headers: {
            "content-type": image.type,
            "cache-control": "private, max-age=3600",
          },
        });
      },
    },
  },
});

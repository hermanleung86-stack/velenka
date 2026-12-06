import { createFileRoute } from "@tanstack/react-router";
import { loadScareImage } from "@/lib/sheet/scare-db";

export const Route = createFileRoute("/api/scare-image")({
  server: {
    handlers: {
      GET: async () => {
        const row = await loadScareImage();
        if (!row) return new Response("Not found", { status: 404 });
        return new Response(Buffer.from(row.bytes), {
          headers: {
            "content-type": row.type,
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});

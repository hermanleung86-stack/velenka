import { createFileRoute } from "@tanstack/react-router";
import { loadBreakScareImage } from "@/lib/sheet/scare-db";

export const Route = createFileRoute("/api/break-scare-image")({
  server: {
    handlers: {
      GET: async () => {
        const row = await loadBreakScareImage();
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

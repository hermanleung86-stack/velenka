import { createFileRoute } from "@tanstack/react-router";
import { loadIntelImage } from "@/lib/sheet/intel-db";

export const Route = createFileRoute("/api/intel-image/$kind/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const kind = params.kind === "brief" ? "brief" : params.kind === "enemy" ? "enemy" : null;
        const id = decodeURIComponent(params.id || "").trim();
        if (!kind || !id) return new Response("Not found", { status: 404 });
        const row = await loadIntelImage(kind, id);
        if (!row) return new Response("Not found", { status: 404 });
        return new Response(Buffer.from(row.bytes), {
          headers: {
            "content-type": row.type,
            "cache-control": "public, max-age=86400",
          },
        });
      },
    },
  },
});

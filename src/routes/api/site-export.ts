import { createFileRoute } from "@tanstack/react-router";
import { exportIndex, exportPart, pinOk } from "@/lib/sheet/site-export";

export const Route = createFileRoute("/api/site-export")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!(await pinOk(request))) return new Response("unauthorized", { status: 401 });
        const url = new URL(request.url);
        const part = url.searchParams.get("part");
        try {
          if (!part || part === "index") {
            const parts = await exportIndex();
            return Response.json({ parts });
          }
          const table = url.searchParams.get("table") ?? "";
          const offset = Number(url.searchParams.get("offset") ?? "0");
          const limit = Number(url.searchParams.get("limit") ?? "0");
          const body = await exportPart(table, offset, limit);
          return new Response(JSON.stringify(body), {
            headers: {
              "content-type": "application/json; charset=utf-8",
              "content-disposition": `attachment; filename="velenka-${part}.json"`,
            },
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "匯出失敗";
          return Response.json({ error: message }, { status: 500 });
        }
      },
    },
  },
});

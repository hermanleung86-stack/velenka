import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createFileRoute } from "@tanstack/react-router";
import sharp from "sharp";
import { portraitFileKey } from "@/lib/sheet/portrait-url";

const SIZE = {
  zoom: { w: 512, h: 768, position: "top" as const },
  body: { w: 720, h: 1280, position: "centre" as const },
};

function artFile(id: string, kind: "zoom" | "body") {
  return join(process.cwd(), ".data/hub/card-art", `${portraitFileKey(id)}-${kind}.png`);
}

export const Route = createFileRoute("/api/card-art/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const kind = new URL(request.url).searchParams.get("kind") === "body" ? "body" : "zoom";
        try {
          const bytes = await readFile(artFile(decodeURIComponent(params.id), kind));
          return new Response(bytes, {
            headers: { "content-type": "image/png", "cache-control": "public, max-age=60" },
          });
        } catch {
          return new Response("not found", { status: 404 });
        }
      },
      POST: async ({ params, request }) => {
        const id = decodeURIComponent(params.id).trim();
        if (!id) return Response.json({ error: "沒有角色" }, { status: 400 });
        const form = await request.formData().catch(() => null);
        const kind = form?.get("kind") === "body" ? "body" : "zoom";
        const file = form?.get("file");
        if (!(file instanceof File) || file.size < 32) return Response.json({ error: "請選一張圖" }, { status: 400 });
        const spec = SIZE[kind];
        const png = await sharp(Buffer.from(await file.arrayBuffer()))
          .rotate()
          .resize(spec.w, spec.h, { fit: "cover", position: spec.position })
          .png()
          .toBuffer();
        const path = artFile(id, kind);
        await mkdir(join(path, ".."), { recursive: true });
        await writeFile(path, png);
        return Response.json({ url: `/api/card-art/${encodeURIComponent(id)}?kind=${kind}&v=${Date.now()}` });
      },
    },
  },
});

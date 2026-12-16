import { spawnSync } from "node:child_process";
import { createFileRoute } from "@tanstack/react-router";
import { fillWardrobeFn, generateWardrobeFn, listWardrobeFn } from "@/lib/sheet/wardrobe";

const ORDER = ["表情", "髮型", "帽子", "衣服", "外套"];

function iconFrom(b64: string) {
  const child = spawnSync(
    "python3",
    ["-c", "import sys,base64\nfrom PIL import Image\nfrom io import BytesIO\nraw=base64.b64decode(sys.stdin.read())\nim=Image.open(BytesIO(raw)).convert('RGB')\nim.thumbnail((128,128))\ncanvas=Image.new('RGB',(128,128),(245,240,230))\ncanvas.paste(im,((128-im.width)//2,(128-im.height)//2))\nbuf=BytesIO(); canvas.save(buf,'JPEG',quality=80)\nsys.stdout.buffer.write(base64.b64encode(buf.getvalue()))"],
    { input: b64, encoding: "utf8", maxBuffer: 2_000_000 },
  );
  if (child.status !== 0) throw new Error(child.stderr?.toString().slice(0, 180) || "小圖失敗");
  return `data:image/jpeg;base64,${child.stdout}`;
}

export const Route = createFileRoute("/api/wardrobe-next")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const host = request.headers.get("host") ?? "";
        if (!host.startsWith("127.0.0.1") && !host.startsWith("localhost")) {
          return new Response("not found", { status: 404 });
        }
        const rows = await listWardrobeFn();
        const next = ORDER.flatMap((kind) => rows.filter((row) => row.kind === kind && !row.ready))[0];
        if (!next) return Response.json({ done: true, left: 0 });
        try {
          const made = await generateWardrobeFn({
            data: { name: next.name, gender: next.gender, kind: next.kind },
          });
          const image = `data:${made.mime};base64,${made.b64}`;
          await fillWardrobeFn({ data: { id: next.id, image, icon: iconFrom(made.b64) } });
          const left = rows.filter((row) => ORDER.includes(row.kind) && !row.ready).length - 1;
          return Response.json({ done: false, kind: next.kind, name: next.name, left });
        } catch (error) {
          const message = error instanceof Error ? error.message : "生成失敗";
          return Response.json({ done: false, error: message, kind: next.kind, name: next.name }, { status: 500 });
        }
      },
    },
  },
});

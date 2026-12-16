import { spawn } from "node:child_process";

/** Crop a plate when the item is floating in too much white or beige, then keep the file small enough to save. */
export async function fitWardrobePlate(image: { mime: string; b64: string }, kind: string) {
  const cropped = kind === "背景" ? image : await cropOrSame(image);
  return packPlate(cropped);
}

async function cropOrSame(image: { mime: string; b64: string }) {
  try {
    const next = await cropTight(image.b64);
    return next ? { mime: "image/png", b64: next } : image;
  } catch {
    return image;
  }
}

/** True when the object and the backdrop are both pale, so the item disappears. */
export function plateIsWashed(b64: string) {
  return new Promise<boolean>((resolve) => {
    const child = spawn("python3", ["-c", WASH]);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += String(chunk);
    });
    child.on("error", () => resolve(false));
    child.on("close", () => resolve(out.trim() === "WASH"));
    child.stdin.write(b64);
    child.stdin.end();
  });
}

const WASH = `
import sys, base64
from io import BytesIO
from PIL import Image
im = Image.open(BytesIO(base64.b64decode(sys.stdin.read()))).convert("RGB")
im.thumbnail((96, 96))
w, h = im.size
px = list(im.getdata())
corners = []
for x, y in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
    corners.append(px[y * w + x])
br = sum(c[0] for c in corners) // 4
bg = sum(c[1] for c in corners) // 4
bb = sum(c[2] for c in corners) // 4
if (br + bg + bb) // 3 < 190:
    print("OK")
    raise SystemExit
close = 0
for r, g, b in px:
    if max(abs(r - br), abs(g - bg), abs(b - bb)) <= 28:
        close += 1
print("WASH" if close / len(px) >= 0.86 else "OK")
`;


const SAVE_LIMIT = 2_200_000;

function packPlate(image: { mime: string; b64: string }) {
  if (image.b64.length <= SAVE_LIMIT) return Promise.resolve(image);
  return new Promise<{ mime: string; b64: string }>((resolve) => {
    const child = spawn("python3", ["-c", PACK]);
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += String(chunk);
    });
    child.on("error", () => resolve(image));
    child.on("close", (code) => {
      const text = out.trim();
      if (code !== 0 || text.length < 32) {
        resolve(image);
        return;
      }
      const mime = text.startsWith("JPEG:") ? "image/jpeg" : "image/png";
      resolve({ mime, b64: text.slice(mime === "image/jpeg" ? 5 : 4) });
    });
    child.stdin.write(image.b64);
    child.stdin.end();
  });
}

function cropTight(b64: string) {
  return new Promise<string | null>((resolve, reject) => {
    const child = spawn("python3", ["-c", CROP]);
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => {
      out += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      err += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(err.slice(0, 160) || "crop"));
        return;
      }
      const text = out.trim();
      resolve(text === "SAME" ? null : text);
    });
    child.stdin.write(b64);
    child.stdin.end();
  });
}

const CROP = `
import sys, base64
from io import BytesIO
from collections import deque
from PIL import Image
raw = base64.b64decode(sys.stdin.read())
im = Image.open(BytesIO(raw)).convert("RGB")
w, h = im.size
px = im.load()
bg = bytearray(w * h)
q = deque()

def push(x, y):
    i = y * w + x
    if bg[i]:
        return
    bg[i] = 1
    q.append((x, y))

for x, y in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)):
    push(x, y)
while q:
    x, y = q.popleft()
    r, g, b = px[x, y]
    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
        if nx < 0 or ny < 0 or nx >= w or ny >= h:
            continue
        i = ny * w + nx
        if bg[i]:
            continue
        r2, g2, b2 = px[nx, ny]
        if max(abs(r2 - r), abs(g2 - g), abs(b2 - b)) <= 22:
            bg[i] = 1
            q.append((nx, ny))
sr = sg = sb = n = 0
br = bgg = bb = nb = 0
for y in range(h):
    row = y * w
    for x in range(w):
        r, g, b = px[x, y]
        if bg[row + x]:
            br += r
            bgg += g
            bb += b
            nb += 1
        else:
            sr += r
            sg += g
            sb += b
            n += 1
if n > 80 and nb > 80:
    sr //= n
    sg //= n
    sb //= n
    br //= nb
    bgg //= nb
    bb //= nb
    dist = max(abs(sr - br), abs(sg - bgg), abs(sb - bb))
    subject_light = (sr + sg + sb) // 3 >= 200
    bg_light = (br + bgg + bb) // 3 >= 200
    if dist <= 36 or (subject_light and bg_light):
        ink = (58, 58, 62) if subject_light else (244, 244, 244)
        for y in range(h):
            row = y * w
            for x in range(w):
                if bg[row + x]:
                    px[x, y] = ink
        recolored = True
    else:
        recolored = False
else:
    recolored = False
minx, miny, maxx, maxy = w, h, -1, -1
for y in range(h):
    row = y * w
    for x in range(w):
        if bg[row + x]:
            continue
        if x < minx: minx = x
        if y < miny: miny = y
        if x > maxx: maxx = x
        if y > maxy: maxy = y
wide = maxx >= minx and (maxx - minx) / w >= 0.9 and (maxy - miny) / h >= 0.9
if maxx < minx or wide:
    if recolored:
        buf = BytesIO()
        im.save(buf, "PNG")
        sys.stdout.write(base64.b64encode(buf.getvalue()).decode())
    else:
        print("SAME")
else:
    pad = int(max(maxx - minx, maxy - miny) * 0.04)
    out = im.crop((max(0, minx - pad), max(0, miny - pad), min(w, maxx + 1 + pad), min(h, maxy + 1 + pad))).resize((w, h), Image.Resampling.LANCZOS)
    buf = BytesIO()
    out.save(buf, "PNG")
    sys.stdout.write(base64.b64encode(buf.getvalue()).decode())
`;

const PACK = `
import sys, base64
from io import BytesIO
from PIL import Image
raw = base64.b64decode(sys.stdin.read())
im = Image.open(BytesIO(raw)).convert("RGB")
limit = 2200000

def dump(image, kind, **opts):
    buf = BytesIO()
    image.save(buf, kind, **opts)
    return base64.b64encode(buf.getvalue()).decode()

text = dump(im, "PNG", optimize=True)
if len(text) <= limit:
    sys.stdout.write("PNG:" + text)
    raise SystemExit
side = max(im.size)
if side > 1600:
    im.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
for quality in (90, 82, 74):
    text = dump(im, "JPEG", quality=quality, optimize=True)
    if len(text) <= limit:
        sys.stdout.write("JPEG:" + text)
        raise SystemExit
sys.stdout.write("JPEG:" + text)
`;

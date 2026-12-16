import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  comicPage,
  comicPanels,
  pickCloseUp,
  pickZoomHalf,
  type ComicRect,
} from "./party-photo.ts";

function overlaps(a: ComicRect, b: ComicRect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function center(frame: { poly: Array<[number, number]> }) {
  const x = frame.poly.reduce((sum, p) => sum + p[0], 0) / frame.poly.length;
  const y = frame.poly.reduce((sum, p) => sum + p[1], 0) / frame.poly.length;
  return { x, y };
}

describe("comic party layout", () => {
  it("prefers the right zoom unless the left close-up is clearly larger", () => {
    assert.equal(pickZoomHalf({ aspect: 0.4, area: 10 }, { aspect: 0.8, area: 12 }), "right");
    assert.equal(pickZoomHalf({ aspect: 0.9, area: 40 }, { aspect: 0.35, area: 12 }), "left");
    assert.equal(pickZoomHalf({ aspect: 0.7, area: 30 }, { aspect: 0.72, area: 28 }), "right");
  });

  it("picks the half whose lower third is empty, even if areas match", () => {
    assert.equal(
      pickCloseUp(
        { aspect: 0.35, area: 7000, lower: 0.72, upper: 0.4 },
        { aspect: 0.55, area: 6900, lower: 0.12, upper: 0.55 },
      ),
      "right",
    );
    assert.equal(
      pickCloseUp(
        { aspect: 0.6, area: 4000, lower: 0.08, upper: 0.6 },
        { aspect: 0.34, area: 8000, lower: 0.8, upper: 0.35 },
      ),
      "left",
    );
  });

  it("packs 1 to 8 panels inside the page", () => {
    for (const mission of [false, true]) {
      for (let n = 1; n <= 8; n++) {
        const page = comicPage(mission, n);
        const frames = comicPanels(n, page.content, page.gutter);
        assert.equal(frames.length, n);
        const centers = frames.map(center);
        for (const frame of frames) {
          assert.ok(frame.w > 40, `panel width ${frame.w}`);
          assert.ok(frame.h > 40, `panel height ${frame.h}`);
          assert.equal(frame.poly.length, 4);
        }
        for (const point of centers) {
          assert.ok(point.x > page.content.x && point.x < page.content.x + page.content.w);
          assert.ok(point.y > page.content.y && point.y < page.content.y + page.content.h);
        }
        for (let i = 0; i < centers.length; i++) {
          for (let j = i + 1; j < centers.length; j++) {
            const dx = centers[i]!.x - centers[j]!.x;
            const dy = centers[i]!.y - centers[j]!.y;
            assert.ok(Math.hypot(dx, dy) > 80, `${n} centers ${i}/${j}`);
          }
        }
        if (n !== 4 && n > 1) {
          for (let i = 0; i < frames.length; i++) {
            for (let j = i + 1; j < frames.length; j++) {
              assert.equal(overlaps(frames[i]!, frames[j]!), false);
            }
          }
        }
      }
    }
  });

  it("splits four people into a skewed 2 by 2 page", () => {
    const page = comicPage(true, 4);
    const frames = comicPanels(4, page.content, page.gutter);
    const centers = frames.map(center);
    const ys = centers.map((point) => point.y).sort((a, b) => a - b);
    const xs = centers.map((point) => point.x).sort((a, b) => a - b);
    assert.ok(ys[2]! - ys[1]! > 80);
    assert.ok(xs[2]! - xs[1]! > 80);
    assert.ok(page.width / (page.height - 156) < 0.9);
  });
});

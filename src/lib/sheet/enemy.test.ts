import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "./gviz.ts";
import { extractSheetImageUrls } from "./enemy-image.ts";
import { parseEnemySource, slugId } from "./enemy.ts";

const MINION_CSV = `"圖片","","","","","","名字","5/6號 嘍囉"
"","","","","","","陣營","ALL"
"","","","","","","近戰","12/14"
"","","","","","","遠程","12/14"
"","","","","","","回避","12/14"
"","","","","","","弱點","沒有"
"","","","","","","生命力","2"
"","","","","","","特殊","生命力餘下1會暈倒"
"","","","","","","簡介","全勢力通用嘍囉， 通常是從Minion 公司雇傭的短期員工。 會接受雇主任何合理命令。"`;

describe("enemy dossier", () => {
  it("maps label/value columns without treating values as labels", () => {
    const [enemy] = parseEnemySource("minion 05/06", parseCsv(MINION_CSV));
    assert.equal(enemy.name, "5/6號 嘍囉");
    assert.equal(enemy.id, "5-6號-嘍囉");
    assert.equal(enemy.affiliation, "ALL");
    assert.equal(enemy.melee, "12/14");
    assert.equal(enemy.ranged, "12/14");
    assert.equal(enemy.dodge, "12/14");
    assert.equal(enemy.weakness, "沒有");
    assert.equal(enemy.hp.max, 2);
    assert.equal(enemy.hp.label, "生命力");
    assert.equal(enemy.special, "生命力餘下1會暈倒");
    assert.match(enemy.bio, /Minion/);
    assert.equal(enemy.fields.some((f) => f.label === "ALL"), false);
    assert.equal(enemy.fields.some((f) => f.label === "12/14"), false);
    assert.deepEqual(
      enemy.fields.map((f) => f.label),
      ["陣營", "近戰", "遠程", "回避", "弱點", "生命力", "特殊", "簡介"],
    );
  });

  it("slugs mixed names", () => {
    assert.equal(slugId("5/6號 嘍囉"), "5-6號-嘍囉");
  });

  it("extracts sheets-images-rt portraits", () => {
    const html = `<div id='embed_1' class='waffle-embedded-object-overlay'><img src='https://docs.google.com/sheets-images-rt/ABC123=s2048' height='355' width='240'></div><meta property="og:image" content="https://lh7-us.googleusercontent.com/docs/AAA=w1200-h630-p">`;
    const urls = extractSheetImageUrls(html);
    assert.equal(urls.length, 1);
    assert.equal(urls[0], "https://docs.google.com/sheets-images-rt/ABC123=s2048");
  });
});

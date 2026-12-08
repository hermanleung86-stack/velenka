export const APPS_SCRIPT_REV = "batch1-attrs-1";

export const APPS_SCRIPT_SOURCE = `/**
 * VELENKA 角色卡雙向同步
 * 擴充功能 → Apps Script → 全部取代貼上 → 部署 → 新增部署 → 網頁應用程式
 * 執行身分：我
 * 存取對象：任何人（匿名也可以。不要選「任何 Google 帳戶」）
 * 每次改腳本都要「新增部署」，舊網址不會自動更新。
 * 版本 ${"batch1-attrs-1"}：建角可帶六項 attributeScores。舊的前三高排序仍然接受。
 * 這份來源只放在程式裡，沒有部署到正式試算表。
 */
var VELENKA_SCRIPT_REV = "batch1-attrs-1";
function doGet(e) {
  return respond_(e, dispatch_(e));
}

function doPost(e) {
  return respond_(e, dispatch_(e));
}

function dispatch_(e) {
  try {
    var body = readBody_(e);
    if (body.action === "ping") {
      return { ok: true, write: true, applied: 0, ping: true, rev: VELENKA_SCRIPT_REV };
    }
    if (body.action === "tabs") {
      return handleTabs_(body);
    }
    if (body.action === "image") {
      return handleImage_(body);
    }
    if (body.action === "portrait" || body.action === "portraits") {
      return handlePortraits_(body);
    }
    if (body.action === "spawn") {
      return handleSpawn_(body);
    }
    if (!body.sheet && !body.updates) {
      return { ok: true, write: false, service: "velenka-sync" };
    }
    return handleWrite_(body);
  } catch (err) {
    return { ok: false, write: false, error: String(err) };
  }
}

function readBody_(e) {
  if (!e) return {};
  if (e.parameter && e.parameter.payload) {
    try { return JSON.parse(e.parameter.payload); } catch (err) {}
  }
  if (e.postData && e.postData.contents) {
    var raw = String(e.postData.contents);
    try { return JSON.parse(raw); } catch (err) {
      var m = raw.match(/(?:^|&)payload=([^&]*)/);
      if (m) {
        try {
          return JSON.parse(decodeURIComponent(m[1].replace(/\\+/g, " ")));
        } catch (err2) {}
      }
    }
  }
  if (e.parameter && e.parameter.sheet) {
    return {
      sheet: e.parameter.sheet,
      updates: [{ cell: e.parameter.cell, value: e.parameter.value }]
    };
  }
  return {};
}

function handleWrite_(body) {
  var ss = SpreadsheetApp.getActive();
  if (body.spreadsheetId) {
    ss = SpreadsheetApp.openById(body.spreadsheetId);
  }
  var sheet = ss.getSheetByName(body.sheet);
  if (!sheet) {
    return { ok: false, write: false, error: "sheet not found: " + body.sheet };
  }
  var updates = body.updates || (body.cell != null ? [{ cell: body.cell, value: body.value }] : []);
  var applied = 0;
  var errors = [];
  for (var i = 0; i < updates.length; i++) {
    try {
      applyOne_(sheet, updates[i]);
      applied++;
    } catch (err) {
      errors.push(String(err));
    }
  }
  return {
    ok: errors.length === 0,
    write: applied > 0 || updates.length === 0,
    applied: applied,
    errors: errors
  };
}

function applyOne_(sheet, u) {
  if (!u) return;
  if (u.cell) {
    setRange_(sheet.getRange(String(u.cell)), u.value);
    return;
  }
  var found = findCell_(sheet, u.findList || u.find);
  if (!found) return;
  if (u.afterLabel) {
    writeAfterLabel_(sheet, found, u.value);
    return;
  }
  var row = found.row + (u.rowOffset || 0);
  var col = u.col != null ? u.col : found.col + (u.colOffset || 0);
  if (row < 1 || col < 1) return;
  setRange_(sheet.getRange(row, col), u.value);
}

function setRange_(range, value) {
  try {
    var merged = range.getMergedRanges();
    if (merged && merged.length) {
      merged[0].getCell(1, 1).setValue(value);
      return;
    }
  } catch (e) {}
  range.setValue(value);
}

function findCell_(sheet, find) {
  var labels = Array.isArray(find) ? find : find ? [find] : [];
  if (!labels.length) return null;
  var values = sheet.getDataRange().getValues();
  for (var i = 0; i < labels.length; i++) {
    var needle = String(labels[i]);
    if (!needle) continue;
    for (var r = 0; r < values.length; r++) {
      for (var c = 0; c < values[r].length; c++) {
        if (String(values[r][c]).indexOf(needle) !== -1) {
          return { row: r + 1, col: c + 1 };
        }
      }
    }
  }
  return null;
}

function writeAfterLabel_(sheet, found, value) {
  var width = 8;
  var values = sheet.getRange(found.row, found.col + 1, 1, width).getValues()[0];
  var skip = /^(專長|強項|强項|弱點)\\d*$|^效果$/;
  for (var i = 0; i < values.length; i++) {
    var v = String(values[i] || "").replace(/\\s+/g, " ").trim();
    var plain = v.replace(/[\\uD800-\\uDFFF]/g, "").trim();
    if (!plain) continue;
    if (skip.test(plain)) continue;
    setRange_(sheet.getRange(found.row, found.col + 1 + i), value);
    return;
  }
  setRange_(sheet.getRange(found.row, found.col + 2), value);
}

function handleTabs_(body) {
  var ss = SpreadsheetApp.getActive();
  if (body.spreadsheetId) {
    ss = SpreadsheetApp.openById(body.spreadsheetId);
  }
  var sheets = ss.getSheets();
  var out = [];
  for (var i = 0; i < sheets.length; i++) {
    var sh = sheets[i];
    out.push({
      name: sh.getName(),
      gid: String(sh.getSheetId()),
      hidden: sh.isSheetHidden()
    });
  }
  return { ok: true, sheets: out };
}

function handleImage_(body) {
  var ss = SpreadsheetApp.getActive();
  if (body.spreadsheetId) {
    ss = SpreadsheetApp.openById(body.spreadsheetId);
  }
  var sheet = ss.getSheetByName(body.sheet);
  if (!sheet) {
    return { ok: false, write: false, error: "sheet not found: " + body.sheet };
  }
  if (!body.data) {
    return { ok: false, write: false, error: "missing image" };
  }
  var mime = body.mime || "image/jpeg";
  var blob = Utilities.newBlob(
    Utilities.base64Decode(body.data),
    mime,
    "portrait.jpg",
  );
  if (body.box) {
    var old = sheet.getImages();
    for (var n = 0; n < old.length; n++) {
      try { old[n].remove(); } catch (err0) {}
    }
    var box = boxPixels_(sheet, String(body.box));
    var fitted = sheet.insertImage(blob, box.col, box.row);
    try {
      fitted.setWidth(box.w);
      fitted.setHeight(box.h);
    } catch (errFit) {}
    return { ok: true, write: true, applied: 1 };
  }
  var col = 1;
  var row = 1;
  var w = 0;
  var h = 0;
  var images = sheet.getImages();
  if (images && images.length) {
    var img = images[0];
    try {
      var anchor = img.getAnchorCell();
      if (anchor) {
        col = anchor.getColumn();
        row = anchor.getRow();
      }
      w = img.getWidth();
      h = img.getHeight();
    } catch (err) {}
    try { img.remove(); } catch (err2) {}
  }
  var placed = sheet.insertImage(blob, col, row);
  if (w && h) {
    try {
      placed.setWidth(w);
      placed.setHeight(h);
    } catch (err3) {}
  }
  return { ok: true, write: true, applied: 1 };
}

function boxPixels_(sheet, a1) {
  var range = sheet.getRange(a1);
  var c1 = range.getColumn();
  var r1 = range.getRow();
  var w = 0;
  var h = 0;
  var c;
  var r;
  for (c = c1; c < c1 + range.getNumColumns(); c++) w += sheet.getColumnWidth(c);
  for (r = r1; r < r1 + range.getNumRows(); r++) h += sheet.getRowHeight(r);
  return { col: c1, row: r1, w: Math.max(w, 40), h: Math.max(h, 40) };
}

function handlePortraits_(body) {
  var ss = SpreadsheetApp.getActive();
  if (body.spreadsheetId) {
    ss = SpreadsheetApp.openById(body.spreadsheetId);
  }
  var names = body.sheets;
  if (!names || !names.length) {
    names = body.sheet ? [body.sheet] : [];
  }
  if (!names.length) return { ok: false, portraits: [], error: "missing sheet" };
  var id = ss.getId();
  var out = [];
  for (var i = 0; i < names.length; i++) {
    var name = String(names[i] || "");
    if (!name) continue;
    var sheet = ss.getSheetByName(name);
    if (!sheet) continue;
    try {
      var gid = sheet.getSheetId();
      var page = UrlFetchApp.fetch(
        "https://docs.google.com/spreadsheets/d/" + id + "/preview/sheet?gid=" + gid,
        { muteHttpExceptions: true, followRedirects: true },
      );
      var html = page.getContentText();
      var match = html.match(/src=["'](https:\\/\\/docs\\.google\\.com\\/sheets-images-rt\\/[^"']+)["']/);
      if (!match) continue;
      var img = UrlFetchApp.fetch(match[1], { muteHttpExceptions: true, followRedirects: true });
      if (img.getResponseCode() !== 200) continue;
      var blob = img.getBlob();
      var mime = blob.getContentType() || "image/jpeg";
      if (String(mime).indexOf("image/") !== 0) continue;
      out.push({
        sheet: name,
        mime: mime,
        data: Utilities.base64Encode(blob.getBytes()),
      });
    } catch (err) {}
  }
  return { ok: out.length > 0, portraits: out, applied: out.length };
}

function handleSpawn_(body) {
  var ss = SpreadsheetApp.getActive();
  if (body.spreadsheetId) {
    ss = SpreadsheetApp.openById(body.spreadsheetId);
  }
  var templateName = body.template || "template-01";
  var template = ss.getSheetByName(templateName);
  if (!template) {
    return { ok: false, write: false, error: "找不到範本 " + templateName };
  }
  var name = String(body.name || "").replace(/[\\:\\/\\?\\*\\[\\]]/g, "").trim();
  if (!name) return { ok: false, write: false, error: "缺少分頁名稱" };
  if (ss.getSheetByName(name)) {
    return { ok: false, write: false, error: "分頁已存在：" + name };
  }
  var copy = template.copyTo(ss);
  copy.setName(name);
  try { copy.showSheet(); } catch (err) {}
  var written = handleWrite_({
    spreadsheetId: body.spreadsheetId,
    sheet: name,
    updates: body.updates || []
  });
  tuneAttributes_(copy, body.attributes || [], body.attributeScores || null);
  writeBeside_(copy, ["强項1", "強項1", "專長1"], (body.bestSkills || [])[0] || "");
  writeBeside_(copy, ["強項2", "强項2", "專長2"], (body.bestSkills || [])[1] || "");
  writeBeside_(copy, ["弱點1", "弱點"], body.worstSkill || "");
  keepBirthFormulas_(copy);
  return {
    ok: written.ok !== false,
    write: true,
    applied: written.applied || 0,
    sheet: name,
    errors: written.errors || [],
    error: written.ok === false ? (written.errors && written.errors[0]) || "寫入未完成" : ""
  };
}

function writeBeside_(sheet, labels, value) {
  if (!value) return;
  var found = findCell_(sheet, labels);
  if (!found) return;
  setRange_(sheet.getRange(found.row, found.col + 2), value);
}

function tuneAttributes_(sheet, chosen, scores) {
  var keys = ["體術", "靈巧", "感知", "社交", "知識", "精神"];
  var useScores = scores && typeof scores === "object";
  var ranked = [];
  if (!useScores) {
    for (var i = 0; i < chosen.length && ranked.length < 3; i++) {
      var key = String(chosen[i] || "").replace(/\\s+/g, "");
      if (key) ranked.push(key);
    }
  }
  var rank = ranked.length >= 3 ? [5, 4, 3] : ranked.length === 2 ? [4, 3] : ranked.length === 1 ? [4] : [];
  var scoreOf = {};
  for (var j = 0; j < ranked.length; j++) scoreOf[ranked[j]] = rank[j];
  var values = sheet.getDataRange().getValues();
  for (var r = 0; r < values.length; r++) {
    for (var c = 2; c < values[r].length; c++) {
      var plain = String(values[r][c] || "").replace(/[^\\u4e00-\\u9fff]/g, "");
      var hit = "";
      for (var k = 0; k < keys.length; k++) {
        if (plain === keys[k]) hit = keys[k];
      }
      if (!hit) continue;
      var attrValue = values[r][c - 2];
      if (attrValue === "" || isNaN(Number(attrValue))) continue;
      var score = useScores ? Number(scores[hit]) : scoreOf[hit] || 2;
      if (useScores && !isFinite(score)) continue;
      sheet.getRange(r + 1, c - 1).setValue(score);
    }
  }
}

function keepBirthFormulas_(sheet) {
  sheet.getRange("E10").setFormula("=N40");
  sheet.getRange("G10").setFormula("=L40");
  sheet.getRange("U6").setFormula("=Q6");
  sheet.getRange("U8").setFormula("=Q8");
}

function respond_(e, obj) {
  var out = JSON.stringify(obj);
  var cb = e && e.parameter && e.parameter.callback;
  if (cb && /^[A-Za-z_]\\w{0,48}$/.test(String(cb))) {
    return ContentService
      .createTextOutput(cb + "(" + out + ")")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(out)
    .setMimeType(ContentService.MimeType.JSON);
}
`;

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadRoster } from "@/lib/sheet/server";
import type { RosterEntry } from "@/lib/sheet/types";

const TABS = ["賬號", "學生", "靈探", "執法隊", "邊防軍", "貴族"] as const;
type Tab = (typeof TABS)[number];

function blob(entry: RosterEntry) {
  return `${entry.occupation ?? ""} ${entry.affiliation ?? ""} ${(entry.tags ?? []).join(" ")}`;
}

function inTab(entry: RosterEntry, tab: Tab) {
  const text = blob(entry);
  if (tab === "學生") return /學生|術士學院/.test(text);
  if (tab === "靈探") return /靈探|偵探/.test(text);
  if (tab === "執法隊") return /執法|快速應變/.test(text);
  if (tab === "邊防軍") return /邊防|小隊長/.test(text);
  if (tab === "貴族") return /貴族/.test(text);
  return true;
}

function portrait(entry: RosterEntry) {
  const src = entry.portrait ?? "";
  if (!src || src.startsWith("data:")) return "";
  return src.startsWith("/") || src.startsWith("http") ? src : `/${src.replace(/^\.\//, "")}`;
}

export function LobbyV45({ onLogin }: { onLogin?: () => void }) {
  const cast = useQuery({ queryKey: ["roster"], queryFn: () => loadRoster(), staleTime: 0, refetchOnMount: "always" });
  const rows = cast.data ?? [];
  const [tab, setTab] = useState<Tab>("賬號");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState("");
  const counts = useMemo(() => {
    const next = {} as Record<Tab, number>;
    for (const name of TABS) next[name] = rows.filter((row) => inTab(row, name)).length;
    return next;
  }, [rows]);
  const shown = rows.filter((row) => {
    if (!inTab(row, tab)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return row.id.toLowerCase().includes(q) || row.name.toLowerCase().includes(q) || blob(row).toLowerCase().includes(q);
  });

  return (
    <div id="lobby-v45">
      <style>{CSS}</style>
      <div className="lb-bg" aria-hidden>
        <img className="lb-street" src="/assets/stage-oldtown-dusk.webp" alt="" />
      </div>
      <img className="lb-standee" src="/assets/amy-base-full.webp" alt="" />
      <div className="lb-shell">
        <header className="lb-head">
          <div className="lb-officer">
            <img src="/assets/amy-base-close.webp" alt="當值官員涅墨西斯" />
          </div>
          <div>
            <div className="lb-duty">當值官員</div>
            <div className="lb-dept">涅墨西斯 · 市民檔案室</div>
            <div className="lb-city">VELENKA</div>
          </div>
        </header>
        <h1 className="lb-title">
          瓦倫卡<span className="dot"> · </span>市民檔案室
        </h1>
        <p className="lb-quote">檔案在此。點開一名市民，再進入角色卡。</p>
        <label className="lb-lab" htmlFor="lbSearch">
          檔案編號
        </label>
        <input id="lbSearch" className="lb-search" value={query} placeholder="搜尋名字或編號" onChange={(event) => setQuery(event.target.value)} />
        <div className="lb-tabs">
          {TABS.map((name) => (
            <button key={name} type="button" className={tab === name ? "on" : ""} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
              <span className="cnt">{counts[name]}</span>
            </button>
          ))}
        </div>
        <a className="lb-create" href="/builder.html?v=67">
          創建角色
        </a>
        <div className="lb-list">
          {cast.isPending ? <div className="lb-empty">正在取出檔案…</div> : null}
          {!cast.isPending && shown.length === 0 ? (
            <div className="lb-empty">
              <span className="seal">◆</span>
              {query.trim() ? "查不到這個檔案。" : "這個分類暫時沒有檔案。"}
            </div>
          ) : null}
          {shown.map((row) => {
            const open = openId === row.id;
            const face = portrait(row);
            return (
              <div className={open ? "lb-row open" : "lb-row"} key={row.id}>
                <button type="button" className="lb-rowhead" aria-expanded={open} onClick={() => setOpenId(open ? "" : row.id)}>
                  <span className="lb-ava">{face ? <img src={face} alt="" /> : <span className="mono">{(row.name || "?").slice(0, 1)}</span>}</span>
                  <span className="lb-names">
                    <span className="lb-en">{row.name || row.id}</span>
                    <span className="lb-zh">{row.id}</span>
                  </span>
                  <span className={row.occupation ? "lb-cat" : "lb-cat none"}>{row.occupation || "未分類"}</span>
                </button>
                {open ? (
                  <div className="lb-detail">
                    <div className="lb-fields">
                      <span>
                        <b>檔案編號</b>
                        {row.id}
                      </span>
                      <span>
                        <b>身份</b>
                        {row.occupation || "未填"}
                      </span>
                      <span>
                        <b>所屬</b>
                        {row.affiliation || "未填"}
                      </span>
                    </div>
                    {row.hp ? (
                      <div className="lb-chips">
                        <span>
                          HP {row.hp.current}/{row.hp.max}
                        </span>
                        {row.stress ? (
                          <span>
                            壓力 {row.stress.current}/{row.stress.max}
                          </span>
                        ) : null}
                        {row.energy ? (
                          <span>
                            能量 {row.energy.current}/{row.energy.max}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    <a className="lb-enter" href={`/card.html?v=66&id=${encodeURIComponent(row.id)}`}>
                      進入角色卡
                    </a>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        <footer className="lb-foot">
          <span className="lb-footnote">檔案室只列出已建立的市民。</span>
          {onLogin ? (
            <button type="button" className="lb-adminlink" onClick={onLogin}>
              登入
            </button>
          ) : null}
        </footer>
      </div>
    </div>
  );
}

const CSS = `
#lobby-v45{position:fixed;inset:0;z-index:80;overflow-y:auto;background:#0b130e;color:#f3ead2;font-family:"Noto Serif TC","Songti TC",serif}
#lobby-v45 .lb-bg{position:fixed;inset:0;z-index:0;pointer-events:none}
#lobby-v45 .lb-street{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 62%;filter:saturate(.82) brightness(.62)}
#lobby-v45 .lb-bg::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,15,10,.94) 0%,rgba(8,15,10,.86) 46%,rgba(8,15,10,.38) 78%,rgba(8,15,10,.55) 100%),linear-gradient(0deg,rgba(8,15,10,.92),transparent 34%)}
#lobby-v45 .lb-standee{position:fixed;z-index:1;right:max(2vw,8px);bottom:0;height:min(94vh,980px);pointer-events:none;filter:drop-shadow(0 18px 34px rgba(0,0,0,.65))}
#lobby-v45 .lb-shell{position:relative;z-index:2;width:min(620px,100%);min-height:100%;display:flex;flex-direction:column;padding:max(22px,env(safe-area-inset-top)) 22px calc(26px + env(safe-area-inset-bottom)) 34px}
#lobby-v45 .lb-shell::before{content:"";position:absolute;left:0;top:0;bottom:0;width:17px;background:linear-gradient(90deg,#0e2015,#22402f 55%,#2c4f3a)}
#lobby-v45 .lb-head{display:flex;gap:16px;align-items:center;margin-bottom:20px}
#lobby-v45 .lb-officer{width:76px;height:92px;padding:3px;border:1.5px solid #c9a86a;border-radius:6px;background:#16281c;flex:none}
#lobby-v45 .lb-officer img{width:100%;height:100%;object-fit:cover;object-position:top;border-radius:3px}
#lobby-v45 .lb-duty{font-size:13px;letter-spacing:.34em;color:#c9a86a}
#lobby-v45 .lb-dept{font-size:16.5px;font-weight:700;color:#f6efdd}
#lobby-v45 .lb-city{margin-top:9px;letter-spacing:.42em;color:#d8c491;font-size:12.5px}
#lobby-v45 .lb-title{font-size:clamp(27px,6.4vw,38px);font-weight:900;line-height:1.25;color:#fbf4df;margin:0 0 8px}
#lobby-v45 .dot{color:#c9a86a}
#lobby-v45 .lb-quote{margin:0 0 18px;font-size:14.5px;line-height:1.75;color:#e8dcbc}
#lobby-v45 .lb-lab{display:block;font-size:13px;letter-spacing:.3em;color:#d8c491;margin-bottom:7px}
#lobby-v45 .lb-search{width:100%;padding:13px 15px;font:inherit;font-size:16px;color:#fbf4df;background:rgba(10,19,13,.85);border:1.5px solid rgba(201,168,106,.65);border-radius:9px}
#lobby-v45 .lb-tabs{display:flex;gap:4px;margin:16px 0 14px;padding:5px;border:1.5px solid rgba(201,168,106,.5);border-radius:11px;background:rgba(10,19,13,.78);overflow:auto}
#lobby-v45 .lb-tabs button{flex:1;padding:10px 2px;font-size:15px;font-weight:700;color:#e8dcbc;border-radius:7px;white-space:nowrap;background:transparent}
#lobby-v45 .lb-tabs button.on{background:linear-gradient(#f8f1de,#eadfc2);color:#22402f}
#lobby-v45 .cnt{font-size:11px;margin-left:4px;opacity:.75}
#lobby-v45 .lb-create{display:block;width:100%;padding:16px 12px;margin-bottom:18px;text-align:center;font-size:19px;font-weight:900;letter-spacing:.42em;color:#22402f;background:linear-gradient(#fbf4df,#ecdfba);border:1.5px solid #c9a86a;border-radius:10px}
#lobby-v45 .lb-list{display:flex;flex-direction:column;gap:9px}
#lobby-v45 .lb-row{border:1.5px solid rgba(201,168,106,.42);border-radius:11px;overflow:hidden;background:rgba(13,24,16,.88)}
#lobby-v45 .lb-rowhead{display:flex;align-items:center;gap:14px;width:100%;padding:10px 14px;text-align:left;color:#f6efdd;background:transparent}
#lobby-v45 .lb-ava{width:52px;height:64px;border:1.5px solid rgba(201,168,106,.8);border-radius:6px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#16281c;flex:none}
#lobby-v45 .lb-ava img{width:100%;height:100%;object-fit:cover;object-position:top}
#lobby-v45 .mono{font-size:24px;color:#e6cd92}
#lobby-v45 .lb-names{flex:1;min-width:0}
#lobby-v45 .lb-en{display:block;font-size:20px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#lobby-v45 .lb-zh{display:block;margin-top:2px;font-size:14px;color:#dcc99c}
#lobby-v45 .lb-cat{font-size:12px;font-weight:800;padding:4px 9px;border-radius:99px;color:#16281c;background:linear-gradient(#e6cd92,#c9a86a);flex:none}
#lobby-v45 .lb-cat.none{color:#e8dcbc;background:none;border:1px dashed rgba(201,168,106,.7)}
#lobby-v45 .lb-detail{padding:13px 15px 15px;border-top:1px dashed rgba(201,168,106,.5);background:linear-gradient(160deg,#f6efdd,#efe2c4);color:#2e3a2f}
#lobby-v45 .lb-fields{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13.5px;margin-bottom:11px}
#lobby-v45 .lb-fields b{letter-spacing:.14em;margin-right:6px}
#lobby-v45 .lb-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
#lobby-v45 .lb-chips span{font-size:12.5px;font-weight:700;padding:3px 10px;border:1.5px solid #2f5540;border-radius:99px}
#lobby-v45 .lb-enter{display:block;width:100%;padding:13px;text-align:center;font-size:16.5px;font-weight:900;letter-spacing:.34em;color:#f3ead2;background:linear-gradient(#2f5540,#1d3828);border:1.5px solid #b08d4f;border-radius:8px}
#lobby-v45 .lb-empty{padding:30px 16px;text-align:center;border:1.5px dashed rgba(201,168,106,.55);border-radius:11px;color:#e8dcbc}
#lobby-v45 .seal{display:block;color:#c9a86a;margin-bottom:5px}
#lobby-v45 .lb-foot{margin-top:auto;padding-top:22px;display:flex;align-items:center;justify-content:space-between;gap:12px}
#lobby-v45 .lb-footnote{font-size:12.5px;color:rgba(232,220,188,.78)}
#lobby-v45 .lb-adminlink{padding:9px 14px;font-size:13.5px;font-weight:800;letter-spacing:.22em;color:#e6cd92;border:1.5px solid rgba(201,168,106,.7);border-radius:8px;background:rgba(10,19,13,.8)}
@media(max-width:760px){#lobby-v45 .lb-standee{opacity:.28;height:46vh;right:-8vw}}
`;

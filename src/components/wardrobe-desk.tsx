import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FoldSection } from "@/components/fold-section";
import { JobBar, useJobProgress } from "@/components/job-bar";
import { getImageGenSettingFn, getWardrobeGenSettingFn, imagePrice, setImageGenSettingFn, setWardrobeGenSettingFn, type ImageGenSetting, type ImageResolution } from "@/lib/sheet/gen-setting";
import { listMissionsFn } from "@/lib/sheet/missions";
import {
  deleteWardrobeFn,
  fillWardrobeFn,
  generateWardrobeFn,
  listWardrobeFn,
  missionUnlockId,
  patchWardrobeFn,
  saveWardrobeFn,
  setWardrobeListedFn,
  bulkWardrobeFn,
  unlockKind,
  wardrobePath,
  type WardrobeGender,
  type WardrobeKind,
} from "@/lib/sheet/wardrobe";

function iconFrom(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("無法做小圖"));
        return;
      }
      const scale = Math.max(size / img.width, size / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("讀不到圖"));
    img.src = dataUrl;
  });
}

function shrinkPlate(dataUrl: string): Promise<string> {
  if (dataUrl.length <= 2_200_000) return Promise.resolve(dataUrl);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const max = 1200;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("讀不到圖"));
    img.src = dataUrl;
  });
}

function failText(error: unknown, fallback: string) {
  if (typeof error === "string" && error.trim()) return error.trim().slice(0, 180);
  if (error instanceof Error && error.message.trim()) return error.message.trim().slice(0, 180);
  if (error && typeof error === "object") {
    const message = "message" in error && typeof error.message === "string" ? error.message.trim() : "";
    if (message) return message.slice(0, 180);
    try {
      const text = JSON.stringify(error);
      if (text && text !== "{}") return text.slice(0, 180);
    } catch {
      /* ignore */
    }
  }
  return fallback;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 960;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("無法讀圖"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.84));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("無法讀圖"));
    };
    img.src = url;
  });
}

export function WardrobeDesk() {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const rows = useQuery({ queryKey: ["wardrobe"], queryFn: () => listWardrobeFn() });
  const imageSetting = useQuery({ queryKey: ["image-gen-setting"], queryFn: () => getImageGenSettingFn() });
  const wardrobeSetting = useQuery({ queryKey: ["wardrobe-gen-setting"], queryFn: () => getWardrobeGenSettingFn() });
  const setting = imageSetting.data ?? { resolution: "1k" as const, quality: "low" as const };
  const wardrobeResolution = wardrobeSetting.data?.resolution ?? "1k";
  const missions = useQuery({ queryKey: ["missions"], queryFn: () => listMissionsFn() });
  const [name, setName] = useState("校服");
  const [gender, setGender] = useState<WardrobeGender>("通用");
  const [kind, setKind] = useState<WardrobeKind>("衣服");
  const [unlock, setUnlock] = useState("未解鎖");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<WardrobeKind | "全部">("全部");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState<"gen" | "save" | null>(null);
  const [batch, setBatch] = useState("");
  const [stage, setStage] = useState("繪製項目");
  const [editId, setEditId] = useState("");
  const [editName, setEditName] = useState("");
  const [editUnlock, setEditUnlock] = useState("");
  const [bulkUnlock, setBulkUnlock] = useState("未解鎖");
  const [zoom, setZoom] = useState("");
  const progress = useJobProgress(busy === "gen");
  useEffect(() => {
    if (busy !== "gen") return;
    const steps = ["送出請求", "模型繪製中", "等待回圖", "整理畫面"];
    let index = 0;
    setStage(steps[0]!);
    const id = window.setInterval(() => {
      index = Math.min(steps.length - 1, index + 1);
      setStage(steps[index]!);
    }, 3500);
    return () => window.clearInterval(id);
  }, [busy]);

  const remove = useMutation({
    mutationFn: (id: string) => deleteWardrobeFn({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success("已刪除");
    },
    onError: () => toast.error("刪除失敗"),
  });

  const patch = useMutation({
    mutationFn: (payload: { id: string; name: string; unlock: string; gender: WardrobeGender }) =>
      patchWardrobeFn({ data: payload }),
    onSuccess: () => {
      setEditId("");
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success("已更新");
    },
    onError: () => toast.error("更新失敗"),
  });

  const listItem = useMutation({
    mutationFn: (payload: { id: string; listed: boolean }) => setWardrobeListedFn({ data: payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
    },
    onError: () => toast.error("沒有改到上架"),
  });
  const bulk = useMutation({
    mutationFn: (payload: { ids: string[]; listed?: boolean; unlock?: string }) => bulkWardrobeFn({ data: payload }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success("已套用到目前這些項目");
    },
    onError: () => toast.error("沒有全部改到"),
  });

  async function generate() {
    if (!name.trim()) return;
    setBusy("gen");
    try {
      const row = await generateWardrobeFn({
        data: { name: name.trim(), gender, kind, note: note.trim() },
      });
      setPreview(`data:${row.mime};base64,${row.b64}`);
    } catch (error) {
      toast.error(failText(error, "生成失敗"));
    } finally {
      setBusy(null);
    }
  }

  async function confirm() {
    if (!preview || !name.trim()) return;
    setBusy("save");
    try {
      const icon = await iconFrom(preview);
      await saveWardrobeFn({
        data: { name: name.trim(), gender, kind, unlock, note: note.trim(), image: preview, icon },
      });
      setPreview("");
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success("已存進更衣室");
    } catch (error) {
      toast.error(failText(error, "儲存失敗"));
    } finally {
      setBusy(null);
    }
  }

  async function paintRow(item: { id: string; name: string; gender: WardrobeGender; kind: WardrobeKind }) {
    const made = await generateWardrobeFn({
      data: { name: item.name, gender: item.gender, kind: item.kind },
    });
    const image = await shrinkPlate(`data:${made.mime};base64,${made.b64}`);
    const icon = await iconFrom(image);
    await fillWardrobeFn({ data: { id: item.id, image, icon } });
  }

  async function generateRow(item: { id: string; name: string; gender: WardrobeGender; kind: WardrobeKind }) {
    if (busy) return;
    setBusy("gen");
    setBatch(item.name);
    try {
      await paintRow(item);
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success(`已生成 ${item.name}`);
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.error(failText(error, "生成失敗"));
    } finally {
      setBatch("");
      setBusy(null);
    }
  }

  async function generateMissing() {
    const order = ["表情", "髮型", "帽子", "衣服", "外套", "套裝", "鞋子", "飾物", "背景", "動作", "動態"] as const;
    const lead = (row: { kind: string; name: string }) => {
      if (row.kind === "表情" && row.name === "驚訝") return 0;
      if (row.kind === "表情" && row.name === "傷心") return 1;
      if (row.kind === "髮型" && row.name === "大波浪") return 0;
      if (row.kind === "髮型" && row.name === "低馬尾") return 1;
      return 2;
    };
    const list = order.flatMap((kind) =>
      (rows.data ?? [])
        .filter((row) => row.kind === kind && !row.ready)
        .sort((a, b) => lead(a) - lead(b) || a.name.localeCompare(b.name, "zh-Hant")),
    );
    if (list.length === 0) {
      toast.info("沒有未生成的項目");
      return;
    }
    setBusy("gen");
    let done = 0;
    try {
      for (const item of list) {
        setBatch(`${done + 1}/${list.length} ${item.kind === "背景" ? "場景" : item.kind} · ${item.name}`);
        await paintRow(item);
        done += 1;
      }
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success(`已生成 ${done} 項`);
    } catch (error) {
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.error(failText(error, `生成到第 ${done} 項時失敗`));
    } finally {
      setBatch("");
      setBusy(null);
    }
  }

  async function makeOne() {
    const label = name.trim();
    if (!label) return;
    setBusy("gen");
    try {
      const made = await generateWardrobeFn({
        data: { name: label, gender, kind, note: note.trim() },
      });
      const image = await shrinkPlate(`data:${made.mime};base64,${made.b64}`);
      const icon = await iconFrom(image);
      await saveWardrobeFn({
        data: { name: label, gender, kind, unlock, note: note.trim(), image, icon },
      });
      void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      toast.success(`已新增${kind}：${label}`);
    } catch (error) {
      toast.error(failText(error, "新增失敗"));
    } finally {
      setBusy(null);
    }
  }

  const shown = (rows.data ?? []).filter((row) => filter === "全部" || row.kind === filter);
  const order = ["表情", "髮型", "帽子", "衣服", "外套", "套裝", "鞋子", "飾物", "背景", "動作", "動態"] as const;
  const shelf = (listed: boolean) =>
    order
      .map((kindName) => ({
        kind: kindName,
        rows: shown.filter((row) => row.kind === kindName && row.listed === listed),
      }))
      .filter((group) => group.rows.length > 0);
  const ids = shown.map((row) => row.id);

  return (
    <div className="mt-6 space-y-4">
      <FoldSection title="生成" defaultOpen={false}>
      <p className="text-sm leading-relaxed text-muted">
        最新的圖在最上面。項目圖示保持小張。換裝的全身用 2K 高清。特寫從這張全身裁出，不再另外生圖。上面的尺寸只影響其他角色圖，現在一張大約 $
        {imagePrice(setting).toFixed(2)}。參考圖每張再加 $0.01。下面的解析度是更衣室項目自己的圖，畫質用高清。
      </p>
      <ImageSizeSetting
        setting={setting}
        onChange={(next) => {
          void setImageGenSettingFn({ data: next }).then(() => {
            void queryClient.invalidateQueries({ queryKey: ["image-gen-setting"] });
          });
        }}
      />
      <WardrobeResolution
        value={wardrobeResolution}
        onChange={(resolution) => {
          void setWardrobeGenSettingFn({ data: { resolution } }).then(() => {
            void queryClient.invalidateQueries({ queryKey: ["wardrobe-gen-setting"] });
          });
        }}
      />
      <p className="kicker">特寫</p>
      <p className="text-sm text-muted">固定另外生成 2K。臉會佔滿畫面，不會再從全身圖裁一小塊。</p>
      {preview ? (
        <div className="space-y-2">
          <img src={preview} alt="" className="mx-auto max-h-52 w-full max-w-xs rounded-[var(--radius-sm)] border border-border object-contain" />
          <div className="flex gap-2">
            <button type="button" disabled={busy !== null} onClick={() => void confirm()} className="h-11 flex-1 rounded-[var(--radius-sm)] bg-accent text-sm text-accent-fg disabled:opacity-50">
              {busy === "save" ? "儲存中…" : "確定"}
            </button>
            <button type="button" disabled={busy !== null} onClick={() => setPreview("")} className="h-11 rounded-[var(--radius-sm)] bg-elevated px-4 text-sm">
              放棄
            </button>
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void generateMissing()}
          className="h-11 rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
        >
          {batch || "生成未生成項目"}
        </button>
        <button
          type="button"
          disabled={busy !== null || !name.trim()}
          onClick={() => void makeOne()}
          className="h-11 rounded-[var(--radius-sm)] bg-elevated text-sm disabled:opacity-50"
        >
          {`新增一個${kind}`}
        </button>
      </div>
      <label className="block text-xs text-subtle">
        名稱
        <input
          value={name}
          maxLength={24}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {(["表情", "髮型", "帽子", "衣服", "外套", "套裝", "鞋子", "飾物", "背景", "動作", "動態"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setKind(item)}
            className={kind === item ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
          >
            {item === "背景" ? "場景" : item}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {(["男", "女", "通用"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setGender(item)}
            className={gender === item ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
          >
            {item}
          </button>
        ))}
      </div>
      <UnlockFields
        value={unlock}
        missions={missions.data ?? []}
        onChange={setUnlock}
      />
      <label className="block text-xs text-subtle">
        補充，可留空
        <input
          value={note}
          maxLength={160}
          onChange={(event) => setNote(event.target.value)}
          className="mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy !== null || !name.trim()}
          onClick={() => void generate()}
          className="h-11 flex-1 rounded-[var(--radius-sm)] bg-fg text-sm text-bg disabled:opacity-50"
        >
          {busy === "gen" ? "生成中…" : "生成"}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
          className="h-11 rounded-[var(--radius-sm)] bg-elevated px-3 text-sm disabled:opacity-50"
        >
          上載
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            void fileToDataUrl(file).then(setPreview).catch(() => toast.error("讀取圖片失敗"));
          }}
        />
      </div>
      {busy === "gen" ? <JobBar label={`${batch || kind} · ${stage}`} value={progress} /> : null}
      <p className="text-xs leading-relaxed text-muted">沒有圖的項目，按名字就會生成。表情跟驚訝那張有唇色的臉，不是假人。新圖照同組已有圖的大小，整件入鏡、少留白邊。勾「上架」的才會出現在玩家更衣室和扭蛋。</p>
      </FoldSection>
      <div className="flex flex-wrap gap-2">
        {(["全部", "表情", "髮型", "帽子", "衣服", "外套", "套裝", "鞋子", "飾物", "背景", "動作", "動態"] as const).map((item) => (
          <button
            key={`shelf-${item}`}
            type="button"
            onClick={() => setFilter(item)}
            className={filter === item ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
          >
            {item === "背景" ? "場景" : item}
          </button>
        ))}
      </div>
      <div className="space-y-2 rounded-[var(--radius-sm)] border border-border p-3">
        <p className="text-xs text-muted">套用到目前篩選的 {ids.length} 項</p>
        <UnlockFields value={bulkUnlock} missions={missions.data ?? []} onChange={setBulkUnlock} />
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={bulk.isPending || ids.length === 0}
            onClick={() => bulk.mutate({ ids, unlock: bulkUnlock })}
            className="h-10 rounded-[var(--radius-sm)] bg-fg text-xs text-bg disabled:opacity-50"
          >
            全部改解鎖
          </button>
          <button
            type="button"
            disabled={bulk.isPending || ids.length === 0}
            onClick={() => bulk.mutate({ ids, listed: true })}
            className="h-10 rounded-[var(--radius-sm)] bg-elevated text-xs disabled:opacity-50"
          >
            全部上架
          </button>
          <button
            type="button"
            disabled={bulk.isPending || ids.length === 0}
            onClick={() => bulk.mutate({ ids, listed: false })}
            className="h-10 rounded-[var(--radius-sm)] bg-elevated text-xs disabled:opacity-50"
          >
            全部下架
          </button>
        </div>
      </div>
      {(["上架", "非上架"] as const).map((zone) => {
        const groups = shelf(zone === "上架");
        return (
          <section key={zone} className="space-y-2">
            <h3 className="font-serif text-lg">{zone}</h3>
            {groups.length === 0 ? <p className="text-sm text-muted">這裡還沒有項目。</p> : null}
            {groups.map((group) => (
        <FoldSection key={`${zone}-${group.kind}`} title={group.kind === "背景" ? "場景" : group.kind} className="space-y-2" defaultOpen={false}>
          <ul className="grid grid-cols-5 gap-1.5">
            {group.rows.map((row) => (
              <li key={row.id} className="overflow-hidden rounded-[var(--radius-sm)] border border-border">
                {row.src || row.ready ? (
                  <button
                    type="button"
                    onClick={() => setZoom(row.src || wardrobePath(row.id, false, row.updatedAt))}
                    className="block w-full"
                  >
                    <img src={row.src || wardrobePath(row.id, true, row.updatedAt)} alt="" className="mx-auto size-16 object-cover" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void generateRow(row)}
                    className="mx-auto flex size-16 items-center justify-center bg-elevated text-[10px] text-subtle disabled:opacity-50"
                  >
                    按名字生成
                  </button>
                )}
                <div className="p-2">
                  {editId === row.id ? (
                    <div className="space-y-1">
                      <input value={editName} onChange={(event) => setEditName(event.target.value)} className="h-8 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-2 text-xs" />
                      <UnlockFields
                        value={editUnlock}
                        missions={missions.data ?? []}
                        onChange={setEditUnlock}
                        compact
                      />
                      <button
                        type="button"
                        onClick={() => patch.mutate({ id: row.id, name: editName, unlock: editUnlock, gender: row.gender })}
                        className="h-8 w-full rounded-[var(--radius-sm)] bg-fg text-xs text-bg"
                      >
                        保存
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy !== null && !row.ready}
                      onClick={() => {
                        if (!row.ready) {
                          void generateRow(row);
                          return;
                        }
                        setEditId(row.id);
                        setEditName(row.name);
                        setEditUnlock(row.unlock);
                      }}
                      className="block w-full text-left disabled:opacity-50"
                    >
                      <p className="truncate text-xs">{row.name}</p>
                      <p className="text-[11px] text-muted">{row.ready ? unlockLabel(row.unlock, missions.data ?? []) : "按名字生成"}</p>
                    </button>
                  )}
                  <label className="mt-1 flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={unlockKind(row.unlock) === "basic"}
                      onChange={(event) =>
                        patch.mutate({
                          id: row.id,
                          name: row.name,
                          unlock: event.target.checked ? "基礎" : "未解鎖",
                          gender: row.gender,
                        })
                      }
                    />
                    基礎解鎖
                  </label>
                  <label className="mt-1 flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={row.listed}
                      onChange={(event) => listItem.mutate({ id: row.id, listed: event.target.checked })}
                    />
                    上架
                  </label>
                  <button type="button" aria-label={`刪除${row.name}`} onClick={() => remove.mutate(row.id)} className="mt-1 flex size-8 items-center justify-center text-muted">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </FoldSection>
            ))}
          </section>
        );
      })}
      {zoom ? (
        <button type="button" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-6" onClick={() => setZoom("")}>
          <img src={zoom} alt="" className="max-h-80 w-full max-w-xs object-contain" />
        </button>
      ) : null}
    </div>
  );
}

function unlockLabel(value: string, missions: Array<{ id: string; title: string }>) {
  const kind = unlockKind(value);
  if (kind === "locked") return "未解鎖";
  if (kind === "basic") return "基礎全賬號";
  if (kind === "gacha") return "抽獎解鎖";
  if (kind === "ending") return "結局獎勵";
  if (kind === "mission") {
    const title = missions.find((row) => row.id === missionUnlockId(value))?.title;
    return title ? `任務後 · ${title}` : "任務後解鎖";
  }
  return value ? `解鎖 ${value}` : "未解鎖";
}

function UnlockFields({
  value,
  missions,
  onChange,
  compact,
}: {
  value: string;
  missions: Array<{ id: string; title: string }>;
  onChange: (next: string) => void;
  compact?: boolean;
}) {
  const kind = unlockKind(value);
  const mode = kind === "text" ? "text" : kind;
  const missionId = missionUnlockId(value);
  const box = compact
    ? "h-8 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-1 text-xs"
    : "mt-1 h-10 w-full rounded-[var(--radius-sm)] border border-border bg-bg px-3 text-sm outline-none";
  return (
    <div className={compact ? "space-y-1" : "space-y-2"}>
      {compact ? null : <p className="text-xs text-subtle">解鎖方式</p>}
      <select
        value={mode}
        onChange={(event) => {
          const next = event.target.value;
          if (next === "locked") onChange("未解鎖");
          else if (next === "basic") onChange("基礎");
          else if (next === "gacha") onChange("扭蛋");
          else if (next === "ending") onChange("結局");
          else if (next === "mission") onChange(missions[0] ? `任務:${missions[0].id}` : "任務:");
          else onChange(value);
        }}
        className={box}
      >
        <option value="locked">未解鎖</option>
        <option value="basic">基礎全賬號</option>
        <option value="mission">任務後自動解鎖</option>
        <option value="gacha">抽獎解鎖</option>
        <option value="ending">特殊互動／結局獎勵</option>
        {mode === "text" ? <option value="text">{value}</option> : null}
      </select>
      {mode === "mission" ? (
        <select
          value={missionId}
          onChange={(event) => onChange(event.target.value ? `任務:${event.target.value}` : "任務:")}
          className={box}
        >
          {missions.length === 0 ? <option value="">還沒有任務</option> : null}
          {missions.map((row) => (
            <option key={row.id} value={row.id}>
              {row.title || row.id}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
}

function WardrobeResolution({
  value,
  onChange,
}: {
  value: ImageResolution;
  onChange: (next: ImageResolution) => void;
}) {
  const sizes = [
    ["1k", "1K"],
    ["2k", "2K"],
  ] as const;
  return (
    <div className="space-y-2">
      <p className="kicker">更衣室人物生成</p>
      <div className="flex flex-wrap gap-2">
        {sizes.map(([item, label]) => (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            className={value === item ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ImageSizeSetting({
  setting,
  onChange,
}: {
  setting: ImageGenSetting;
  onChange: (next: ImageGenSetting) => void;
}) {
  const sizes = [
    ["1k", "1K"],
    ["2k", "2K"],
  ] as const;
  const grades = [
    ["low", "低"],
    ["medium", "中"],
  ] as const;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {sizes.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onChange({ ...setting, resolution: value })}
            className={setting.resolution === value ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange({ resolution: "2k", quality: "medium" })}
          className={
            setting.resolution === "2k" && setting.quality === "medium"
              ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg"
              : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"
          }
        >
          2K 高清
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {grades.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => onChange({ ...setting, quality: value })}
            className={setting.quality === value ? "h-9 rounded-[var(--radius-sm)] bg-fg px-3 text-xs text-bg" : "h-9 rounded-[var(--radius-sm)] bg-elevated px-3 text-xs"}
          >
            {`畫質${label}`}
          </button>
        ))}
      </div>
    </div>
  );
}

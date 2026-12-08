import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CharacterView } from "@/components/character/character-view";
import { JumpScareWatch } from "@/components/jump-scare";
import { PartyStrip } from "@/components/party-strip";
import { SheetLoading } from "@/components/sheet-loading";
import { useControl } from "@/components/control-claim";
import { uploadCutoutFn } from "@/lib/sheet/cutout";
import {
  loadCharacterFn,
  updateCharacterFn,
  updateStatFn,
  uploadCharacterPortraitFn,
} from "@/lib/sheet/server";
import type { Character, StatField } from "@/lib/sheet/types";
import { applyStat, ensureCharacter } from "@/lib/sheet/parse";
import { commitSheetLabFn, sheetLabAccessFn } from "@/lib/sheet/sheet-lab-api";
import type { SheetAction } from "@/lib/sheet/sheet-play";
import { withArmorTotal } from "@/lib/sheet/catalog";
import { readWebhook } from "@/lib/sheet/overlay";
import { readPilotId } from "@/lib/control/pilot";
import { useGameRules } from "@/components/gm-line";
import { isAdminUnlocked } from "@/lib/admin-gate";
import { useLiveInterval } from "@/lib/live-interval";
import { PLAY_SYNC_MS } from "@/lib/sheet/types";

export const Route = createFileRoute("/c/$id")({
  loader: async ({ params }) => {
    try {
      return ensureCharacter(
        await loadCharacterFn({ data: { id: params.id } }),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "讀取失敗";
      throw new Error(message);
    }
  },
  pendingMs: 0,
  pendingComponent: () => (
    <SheetLoading
      title="正在開啟卷宗"
      detail="從中繼站載入中。"
    />
  ),
  component: CharacterPage,
  errorComponent: ({ error }) => (
    <main className="mx-auto flex min-h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="kicker">CITY OF VELENKA</p>
      <p className="font-serif text-2xl">找不到檔案</p>
      <p className="text-sm text-muted">
        {(error instanceof Error ? error.message : "") || "這個分頁不存在"}
      </p>
      <Link to="/" onClick={() => window.sessionStorage.setItem("velenka-place", "/")} className="mt-2 text-sm text-accent">
        返回
      </Link>
    </main>
  ),
});

function CharacterPage() {
  const { id } = Route.useParams();
  const initial = Route.useLoaderData();
  const queryClient = useQueryClient();
  const [sheetWritten, setSheetWritten] = useState<boolean | null>(null);
  const [draft, setDraft] = useState<Character | null>(null);
  const persistBase = useRef<Character | null>(null);
  const playGen = useRef(Date.now());
  const latest = useRef<Character | null>(null);
  const pendingPlayAt = useRef(0);
  const statTarget = useRef<Partial<Record<StatField, number>>>({});
  const statBusy = useRef(0);
  const appliedSeq = useRef(0);
  useControl();
  const lab = id.startsWith("sheetlab-");
  const access = useQuery({
    queryKey: ["sheet-lab-access", id],
    queryFn: () => {
      if (lab) window.sessionStorage.setItem("velenka-sheet-lab", "lab-sheet-owner");
      return sheetLabAccessFn({
        data: { id, ticket: window.sessionStorage.getItem("velenka-sheet-lab") ?? "" },
      });
    },
    enabled: lab,
  });
  const revRef = useRef(0);
  const liveTick = useLiveInterval(PLAY_SYNC_MS, draft === null && !lab);

  const query = useQuery({
    queryKey: ["character", id],
    queryFn: async () => {
      const remote = ensureCharacter(
        await loadCharacterFn({ data: { id } }),
      );
      const local = queryClient.getQueryData<Character>(["character", id]);
      if (lab) {
        const localRev = Number((local as { sheetLabRev?: number } | undefined)?.sheetLabRev) || 0;
        const remoteRev = Number((remote as { sheetLabRev?: number }).sheetLabRev) || 0;
        if (local && localRev > remoteRev) return local;
        return remote;
      }
      if (!local) return remote;
      if (
        (Number(remote.sheetPulledAt) || 0) < (Number(local.sheetPulledAt) || 0)
      ) {
        return local;
      }
      const localPlay = Number(local.playUpdatedAt) || 0;
      const remotePlay = Number(remote.playUpdatedAt) || 0;
      const justEdited = pendingPlayAt.current > Date.now() - 12_000;
      const holdLook = (Number(local.downtime?.look?.rev) || 0) > (Number(remote.downtime?.look?.rev) || 0);
      if (justEdited || localPlay > remotePlay || holdLook) {
        return {
          ...remote,
          portrait: local.portrait || remote.portrait,
          bodyPortrait: local.bodyPortrait || remote.bodyPortrait,
          zoomPortrait: local.zoomPortrait || remote.zoomPortrait,
          wornBody: local.wornBody || remote.wornBody,
          wornZoom: local.wornZoom || remote.wornZoom,
          motionPortrait: local.motionPortrait || remote.motionPortrait,
          downtime: local.downtime ?? remote.downtime,
          dollLook: local.dollLook ?? remote.dollLook,
          dollDance: local.dollDance ?? remote.dollDance,
          dollTalk: local.dollTalk ?? remote.dollTalk,
          figureFace: local.figureFace ?? remote.figureFace,
          hpFigure: local.hpFigure ?? remote.hpFigure,
          parts: local.parts ?? remote.parts,
          partMarks: local.partMarks ?? remote.partMarks,
          nameBlood: local.nameBlood,
          hp: local.hp,
          energy: local.energy,
          stress: local.stress,
          knowledge: local.knowledge,
          items: local.items,
          weapons: local.weapons,
          armors: local.armors,
          playUpdatedAt: Math.max(localPlay, remotePlay, pendingPlayAt.current),
        };
      }
      return remote;
    },
    initialData: undefined,
    placeholderData: (prev) => prev ?? ensureCharacter(initial),
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: lab ? 1000 : draft === null ? liveTick : false,
    refetchIntervalInBackground: lab,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 30 * 60 * 1000,
  });
  latest.current = draft ?? query.data ?? null;
  useEffect(() => {
    const fromCard = Number((query.data as { sheetLabRev?: number } | undefined)?.sheetLabRev) || 0;
    const fromAccess = access.data?.rev ?? 0;
    revRef.current = Math.max(revRef.current, fromCard, fromAccess);
  }, [access.data, query.data]);
  const rules = useGameRules();
  const openedFor = useRef("");
  const editPaused = useRef(false);
  useEffect(() => {
    editPaused.current = false;
    openedFor.current = "";
  }, [id]);
  useEffect(() => {
    if (lab || !rules.data?.gmEdit || !isAdminUnlocked() || !query.data) return;
    if (editPaused.current || openedFor.current === id) return;
    openedFor.current = id;
    setDraft((current) => current ?? query.data);
  }, [lab, id, rules.data?.gmEdit, query.data]);

  const mutate = useMutation({
    mutationFn: async (change: { field: StatField; value: number; seq: number }) => {
      const holder = readPilotId();
      return updateStatFn({
        data: {
          id,
          field: change.field,
          value: change.value,
          holder,
          clerkPin: "",
          seq: change.seq,
          seenPulledAt: latest.current?.sheetPulledAt,
        },
      });
    },
    onMutate: async (change) => {
      if (change.seq < appliedSeq.current) return { prev: undefined };
      appliedSeq.current = change.seq;
      pendingPlayAt.current = Date.now();
      await queryClient.cancelQueries({ queryKey: ["character", id] });
      const prev = queryClient.getQueryData<Character>(["character", id]);
      if (prev && change.seq === appliedSeq.current) {
        queryClient.setQueryData(
          ["character", id],
          applyStat(prev, change.field, change.value),
        );
      }
      return { prev };
    },
    onSuccess: (result, change) => {
      if (change.seq !== playGen.current) return;
      if ("denied" in result && result.denied) {
        toast.error("登入自己的角色才能改生命、能量和壓力");
        if (result.character) {
          queryClient.setQueryData(["character", id], result.character);
        }
        return;
      }
      if ("stale" in result && result.stale) {
        const pulled = result.character?.sheetPulledAt ?? 0;
        const minePulled = latest.current?.sheetPulledAt ?? 0;
        if (result.character && pulled > minePulled) {
          queryClient.setQueryData(["character", id], result.character);
        }
        return;
      }
      setSheetWritten(result.sheetWritten);
      if (result.character) {
        queryClient.setQueryData(["character", id], result.character);
      }
      void queryClient.invalidateQueries({ queryKey: ["party-live"] });
    },
    onSettled: () => {
      statBusy.current = Math.max(0, statBusy.current - 1);
      if (statBusy.current === 0) statTarget.current = {};
    },
    onError: () => toast.error("更新失敗"),
  });

  function queueStat(field: StatField, value: number) {
    const rendered = Math.round(Number(latest.current?.[field]?.current) || 0);
    const delta = value - rendered;
    const pending = statTarget.current[field];
    const next = statBusy.current > 0 && pending != null ? pending + delta : value;
    statTarget.current[field] = next;
    statBusy.current += 1;
    playGen.current += 1;
    pendingPlayAt.current = Date.now();
    mutate.mutate({ field, value: next, seq: playGen.current });
  }

  const saveAll = useMutation({
    mutationFn: async (character: Character) => {
      return updateCharacterFn({
        data: {
          id,
          character,
          holder: readPilotId(),
          clerkPin: "",
          seq: playGen.current,
          seenPulledAt: character.sheetPulledAt,
        },
      });
    },
    onSuccess: (result, character) => {
      if ("stale" in result && result.stale) {
        if (result.character) {
          queryClient.setQueryData(["character", id], result.character);
        }
        toast.error("資料較新，已重新載入");
        setDraft(null);
        return;
      }
      const saved = result.character ?? character;
      queryClient.setQueryData(["character", id], saved);
      setSheetWritten(result.sheetWritten);
      editPaused.current = false;
      openedFor.current = id;
      setDraft(isAdminUnlocked() ? saved : null);
      toast.success("已儲存");
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["party-live"] });
    },
    onError: () => toast.error("儲存失敗"),
  });

  const saveGear = useMutation({
    mutationFn: async (character: Character) => {
      const sentSeq = playGen.current;
      const result = await updateCharacterFn({
        data: {
          id,
          character,
          holder: readPilotId(),
          clerkPin: "",
          seq: sentSeq,
          seenPulledAt: character.sheetPulledAt,
        },
      });
      return { ...result, sentSeq };
    },
    onSuccess: (result, character) => {
      if (result.sentSeq !== playGen.current) return;
      if ("denied" in result && result.denied) {
        if (result.character) queryClient.setQueryData(["character", id], result.character);
        toast.error("只有這個角色的主人或 GM 能改");
        return;
      }
      if ("stale" in result && result.stale) {
        const pulled = result.character?.sheetPulledAt ?? 0;
        const minePulled = latest.current?.sheetPulledAt ?? 0;
        if (result.character && pulled > minePulled) {
          queryClient.setQueryData(["character", id], result.character);
        }
        return;
      }
      const current = queryClient.getQueryData<Character>(["character", id]);
      if (current && (current.playUpdatedAt ?? 0) > (character.playUpdatedAt ?? 0)) {
        setSheetWritten(result.sheetWritten);
        return;
      }
      const saved = {
        ...result.character,
        hp: character.hp,
        energy: character.energy,
        stress: character.stress,
        wornBody: current?.wornBody || result.character.wornBody,
        wornZoom: current?.wornZoom || result.character.wornZoom,
        motionPortrait: current?.motionPortrait || result.character.motionPortrait,
        dollLook: current?.dollLook ?? result.character.dollLook,
        dollDance: current?.dollDance ?? result.character.dollDance,
        dollTalk: current?.dollTalk ?? result.character.dollTalk,
      };
      queryClient.setQueryData(["character", id], saved);
      setSheetWritten(result.sheetWritten);
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["party-live"] });
    },
    onError: () => {
      toast.error("寫回失敗");
    },
  });

  const portrait = useMutation({
    mutationFn: async (dataUrl: string) =>
      uploadCharacterPortraitFn({
        data: { id, dataUrl, webhook: readWebhook() },
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(["character", id], result.character);
      void queryClient.invalidateQueries({ queryKey: ["roster"] });
      void queryClient.invalidateQueries({ queryKey: ["cutouts"] });
      toast.success(result.sheetOk ? "底圖已更新，並寫進 Sheet" : "底圖已更新");
    },
    onError: () => toast.error("頭像更新失敗"),
  });

  const body = useMutation({
    mutationFn: async (dataUrl: string) =>
      uploadCutoutFn({ data: { id, kind: "worn", dataUrl } }),
    onMutate: (dataUrl) => {
      const prev = queryClient.getQueryData<Character>(["character", id]);
      if (prev) queryClient.setQueryData(["character", id], { ...prev, wornBody: dataUrl });
      return { prev };
    },
    onSuccess: (result) => {
      queryClient.setQueryData(["character", id], (current: Character | undefined) =>
        current ? { ...current, wornBody: result.url } : current,
      );
      toast.success("全身已更新");
    },
    onError: (_error, _dataUrl, context) => {
      if (context?.prev) queryClient.setQueryData(["character", id], context.prev);
      toast.error("全身更新失敗");
    },
  });

  const zoom = useMutation({
    mutationFn: async (dataUrl: string) =>
      uploadCutoutFn({ data: { id, kind: "wornzoom", dataUrl } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["character", id], (current: Character | undefined) =>
        current ? { ...current, wornZoom: result.url } : current,
      );
    },
    onError: () => toast.error("特寫更新失敗"),
  });

  const motion = useMutation({
    mutationFn: async (dataUrl: string) =>
      uploadCutoutFn({ data: { id, kind: "motion", dataUrl } }),
    onSuccess: (result) => {
      queryClient.setQueryData(["character", id], (current: Character | undefined) =>
        current ? { ...current, motionPortrait: result.url } : current,
      );
      toast.success("動態已更新，之前的動態已換掉");
    },
    onError: () => toast.error("動態更新失敗"),
  });

  if (query.isError || !query.data) {
    const message =
      query.error instanceof Error ? query.error.message : "讀取失敗";
    return (
      <main className="mx-auto flex min-h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-serif text-2xl">找不到角色</p>
        <p className="text-sm text-muted">{message}</p>
        <Link to="/" onClick={() => window.sessionStorage.setItem("velenka-place", "/")} className="mt-2 text-sm text-accent">
          返回
        </Link>
      </main>
    );
  }

  const character = ensureCharacter(draft ?? query.data);

  return (
    <>
      <JumpScareWatch tabId={id} />
      <CharacterView
        key={id}
        character={character}
        sheetWritten={sheetWritten}
        editing={draft !== null}
        saving={saveAll.isPending}
        onStat={(field: StatField, value: number) => queueStat(field, value)}
        onPatch={(fn: (current: Character) => Character) => setDraft((d) => fn(d ?? query.data))}
        onEdit={() => {
          editPaused.current = false;
          openedFor.current = id;
          persistBase.current = query.data;
          setDraft(query.data);
        }}
        onCancel={() => {
          editPaused.current = true;
          setDraft(null);
        }}
        onSave={() => {
          if (!draft) return;
          playGen.current += 1;
          saveAll.mutate(draft);
        }}
        onGear={(fn: (current: Character) => Character) => {
          const next = withArmorTotal(fn(character));
          if (draft) {
            setDraft(next);
            return;
          }
          playGen.current += 1;
          pendingPlayAt.current = Date.now();
          void queryClient.cancelQueries({ queryKey: ["character", id] });
          const stamped = { ...next, playUpdatedAt: pendingPlayAt.current };
          persistBase.current = character;
          queryClient.setQueryData(["character", id], stamped);
          saveGear.mutate(stamped);
        }}
        onPlayPatch={(fn: (current: Character) => Character) => {
          playGen.current += 1;
          pendingPlayAt.current = Date.now();
          void queryClient.cancelQueries({ queryKey: ["character", id] });
          const stamped = { ...fn(character), playUpdatedAt: pendingPlayAt.current };
          persistBase.current = character;
          queryClient.setQueryData(["character", id], stamped);
          saveGear.mutate(stamped);
        }}
        onPortrait={(dataUrl: string) => portrait.mutate(dataUrl)}
        onBody={(dataUrl: string) => body.mutate(dataUrl)}
        onZoom={(dataUrl: string) => zoom.mutate(dataUrl)}
        onMotion={(dataUrl: string) => motion.mutate(dataUrl)}
        footer={draft ? undefined : <PartyStrip selfId={id} selfCharacter={character} />}
        labMine={Boolean(access.data?.mine)}
        onLab={lab ? async (action: SheetAction) => {
          const result = await commitSheetLabFn({
            data: { id, rev: revRef.current, action, ticket: window.sessionStorage.getItem("velenka-sheet-lab") ?? "" },
          });
          if (typeof result.rev === "number") revRef.current = Math.max(revRef.current, result.rev);
          if (result.character) {
            const next = ensureCharacter(result.character);
            queryClient.setQueryData(["character", id], next);
            setDraft((current) => (current ? next : current));
          }
          if (result.error) toast.error(result.error);
          return result;
        } : undefined}
      />
    </>
  );
}

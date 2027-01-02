import { useEffect, useRef, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { DAILY_REASONS, DAILY_STATUS, DAILY_TYPES, canBulkClean, checklistComplete, checklistKindFor, checklistSummary, readChecklist, writeChecklist } from "@/lib/daily-cleaning";
import { useRefLists } from "@/hooks/use-refs";
import { FACILITY_STATUS, ROOM_STATUS, addDays, fmtDate, fmtDateTime, opts, todayWIB } from "@/lib/sim";
import { cn } from "@/lib/utils";
import { Field, PageHeader, Panel, SelectBox, StatusBadge } from "./kit";

const api = getRouteApi("/_authenticated/operasional/kebersihan");
const ROOM_LABELS: Record<string, string> = { ...ROOM_STATUS, OCCUPIED: "Terpakai" };
const URGENT = ["DIRTY", "CLEANING"];
const BLOCKED = ["MAINTENANCE", "CLOSED"];

type Pick = { kind: "room"; room: Row; reason: string } | { kind: "routine"; task: Row };
type Mode = "work" | "skip" | "detail";

export function KebersihanPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const checklists = useRefLists().checklists;
  const today = todayWIB();
  const navigate = api.useNavigate();
  const search = api.useSearch();
  const date = search.date && /^\d{4}-\d{2}-\d{2}$/.test(search.date) ? search.date : today;
  const isToday = date === today;
  const lock = me?.buildingCode ?? "";
  const lockZone = me?.zoneCode ?? "";
  const canClean = !!me?.can("hk.clean");
  const canWork = canClean && isToday;
  const [pickedBuilding, setPickedBuilding] = useState("");
  const [pick, setPick] = useState<Pick | null>(null);
  const [mode, setMode] = useState<Mode>("work");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [stepNotes, setStepNotes] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("DND");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);

  const q = useQuery({
    queryKey: ["kebersihan", date, lock || "ALL", lockZone || "ALL"],
    enabled: me !== undefined,
    queryFn: async () => {
      let bq = db("buildings").select("id,code,name,floors,zones(code)").order("code");
      if (lock) bq = bq.eq("code", lock);
      let buildings = (await fetchAll(() => bq)) as Row[];
      if (lockZone) buildings = buildings.filter((b) => b.zones?.code === lockZone);
      let tasks: Row[] = [];
      if (!lockZone || buildings.length) {
        let tq = db("daily_cleaning_tasks").select("*").eq("task_date", date).order("unit_code").order("id");
        if (lock) tq = tq.eq("building_code", lock);
        else if (lockZone) tq = tq.in("building_code", buildings.map((b) => String(b.code)));
        tasks = (await fetchAll(() => tq)) as Row[];
      }
      const buildingIds = buildings.map((b) => b.id);
      const rooms = buildingIds.length
        ? ((await fetchAll(() =>
            db("rooms").select("id,code,floor,status,building_id,cleaning_checklist,cleaning_photo_path").in("building_id", buildingIds).order("floor").order("code"),
          )) as Row[])
        : [];
      const facilities = buildingIds.length
        ? ((await fetchAll(() =>
            db("facilities").select("id,code,status,building_id").in("building_id", buildingIds),
          )) as Row[])
        : [];
      // Tiket perbaikan yang selesai dalam 7 hari terakhir menandai kamar "pasca teknisi".
      let repairs: Row[] = [];
      try {
        repairs = (await fetchAll(() =>
          db("maintenance_tickets").select("unit_code,status,resolved_at").eq("status", "RESOLVED").gte("resolved_at", addDays(today, -7)),
        )) as Row[];
      } catch {
        repairs = [];
      }
      return { buildings, tasks, rooms, facilities, repairs };
    },
  });

  // Siapkan tugas rutin hari ini otomatis saat halaman dibuka (hanya petugas dengan izin kerja).
  const prepared = useRef(false);
  useEffect(() => {
    if (me === undefined || !canWork || prepared.current) return;
    prepared.current = true;
    void supabase.rpc("prepare_daily_cleaning").then(({ error }) => {
      if (!error) void qc.invalidateQueries({ queryKey: ["kebersihan"] });
    });
  }, [me, canWork, qc]);

  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["kebersihan"] }),
    qc.invalidateQueries({ queryKey: ["housekeeping"] }),
    qc.invalidateQueries({ queryKey: ["daily-cleaning"] }),
    qc.invalidateQueries({ queryKey: ["qc"] }),
    qc.invalidateQueries({ queryKey: ["reports"] }),
    qc.invalidateQueries({ queryKey: ["task-counts"] }),
  ]);

  const prepare = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("prepare_daily_cleaning");
      if (error) throw error;
      return Number(data ?? 0);
    },
    onSuccess: (n) => {
      toast.success(n ? `${n} tugas baru disiapkan.` : "Tugas hari ini sudah lengkap.");
      void refresh();
    },
    onError: () => toast.error("Tugas harian gagal disiapkan. Periksa izin Anda."),
  });

  const buildings: Row[] = q.data?.buildings ?? [];
  const rooms: Row[] = q.data?.rooms ?? [];
  const tasks: Row[] = q.data?.tasks ?? [];
  const repairCodes = new Set((q.data?.repairs ?? []).map((t) => String(t.unit_code)));
  const facilityByCode = new Map(((q.data?.facilities ?? []) as Row[]).map((f) => [String(f.code), f]));
  const activeCode = lock || (buildings.some((b) => b.code === pickedBuilding) ? pickedBuilding : (buildings[0]?.code ?? ""));
  const activeBuilding = buildings.find((b) => b.code === activeCode) ?? null;
  const activeRooms = rooms.filter((r) => r.building_id === activeBuilding?.id).sort((a, b) => Number(a.floor) - Number(b.floor) || String(a.code).localeCompare(String(b.code)));
  const activeTasks = tasks.filter((t) => t.building_code === activeCode);

  // Tugas rutin per kamar dan tugas fasilitas/area umum.
  const roomTasks = new Map<string, Row>();
  const roomTaskByCode = new Map<string, Row>();
  const otherTasks: Row[] = [];
  for (const t of activeTasks) {
    if (t.task_type === "FASILITAS" || t.task_type === "AREA") otherTasks.push(t);
    else {
      if (t.source_id) roomTasks.set(t.source_id, t);
      if (t.unit_code) roomTaskByCode.set(t.unit_code, t);
    }
  }
  const taskOfRoom = (r: Row): Row | undefined => roomTasks.get(r.id) ?? roomTaskByCode.get(r.code);

  const reasonOf = (r: Row): string => {
    if (r.status === "DIRTY") return repairCodes.has(String(r.code)) ? "Pasca teknisi" : "Check-out";
    if (r.status === "CLEANING") return "Bersih ulang";
    return "";
  };
  const urgentNow = (r: Row) => isToday && URGENT.includes(String(r.status));

  const statsFor = (b: Row) => {
    const bRooms = rooms.filter((r) => r.building_id === b.id);
    const byId = new Map(bRooms.map((r) => [r.id, r]));
    const bTasks = tasks.filter((t) => t.building_code === b.code);
    const routine = bTasks.filter((t) => {
      if (t.task_type === "FASILITAS" || t.task_type === "AREA") return true;
      const room = byId.get(t.source_id);
      return !room || (!BLOCKED.includes(room.status) && room.status !== "WAITING_QC");
    });
    const done = routine.filter((t) => t.status !== "BELUM").length;
    const urgent = isToday ? bRooms.filter((r) => URGENT.includes(r.status)).length : 0;
    return { total: routine.length, done, urgent };
  };
  const activeStats = activeBuilding ? statsFor(activeBuilding) : { total: 0, done: 0, urgent: 0 };
  const priorityRooms = activeRooms.filter(urgentNow);
  const floors = new Map<number, Row[]>();
  for (const r of activeRooms) {
    const f = Number(r.floor) || 0;
    floors.set(f, [...(floors.get(f) ?? []), r]);
  }
  const floorKeys = [...floors.keys()].sort((a, b) => a - b);

  const loadPhotos = async (paths: string[]) => {
    setPhotoUrls([]);
    const urls = await Promise.all(
      (paths ?? []).map(async (path: string) => {
        const res = await supabase.storage.from("housekeeping-photos").createSignedUrl(path, 120);
        return res.data?.signedUrl ?? "";
      }),
    );
    setPhotoUrls(urls.filter(Boolean));
  };
  const openRoom = (room: Row) => {
    setPick({ kind: "room", room, reason: reasonOf(room) || "Prioritas" });
    setMode("work");
    setChecks({});
    setStepNotes({});
    setNotes("");
    setPhoto(null);
    setPhotoUrls([]);
  };
  const openRoutine = (task: Row, next: Mode = "work") => {
    setPick({ kind: "routine", task });
    setMode(task.status === "BELUM" && isToday ? next : "detail");
    const marks = readChecklist(task.checklist);
    setChecks(marks.checks);
    setStepNotes(marks.notes);
    setNotes(next === "skip" ? "" : (task.notes ?? ""));
    setReason(task.skip_reason ?? "DND");
    setPhoto(null);
    if (task.status !== "BELUM") void loadPhotos(task.photo_paths ?? []);
    else setPhotoUrls([]);
  };

  const steps: string[] = pick?.kind === "room" ? checklists.ROOM : pick?.task ? (checklists[checklistKindFor(String(pick.task.task_type))] ?? []) : [];
  const marks = { checks, notes: stepNotes };
  const allChecked = checklistComplete(steps, marks);
  const detailMarks = pick?.kind === "routine" ? readChecklist(pick.task.checklist) : null;

  const uploadPhoto = async (folder: string, file: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Gunakan JPG, PNG, WebP maksimal 5 MB.");
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const res = await supabase.storage.from("housekeeping-photos").upload(path, file, { contentType: file.type });
    if (res.error) throw new Error("Foto gagal diunggah. Maksimal 5 MB.");
    return path;
  };

  const save = useMutation({
    mutationFn: async (next: "SELESAI" | "DILEWATI") => {
      if (!pick || !canWork || !me) throw new Error("Tidak memiliki izin.");
      if (pick.kind === "room") {
        const room = pick.room;
        if (!allChecked) throw new Error("Centang semua langkah atau isi keterangan untuk langkah yang tidak dicentang.");
        if (!photo) throw new Error("Unggah foto bukti kebersihan.");
        const path = await uploadPhoto(`${me.id}/checkout/${room.id}`, photo);
        try {
          const summary = `${checklistSummary(steps, marks)}${notes.trim() ? `\nCatatan: ${notes.trim()}` : ""}`;
          const res = await db("rooms").update({ status: "WAITING_QC", cleaning_checklist: summary, cleaning_photo_path: path }).eq("id", room.id).eq("status", room.status).select("id");
          if (res.error || res.data?.length !== 1) throw new Error("Kamar gagal disimpan atau sudah diubah petugas lain. Muat ulang.");
          // Tandai juga tugas harian kamar ini selesai agar tidak dikerjakan dua kali.
          const task = taskOfRoom(room);
          if (task && task.status === "BELUM") {
            const merged = writeChecklist(checks, stepNotes);
            await db("daily_cleaning_tasks").update({ status: "SELESAI", checklist: merged, photo_paths: [path], skip_reason: null }).eq("id", task.id).eq("status", "BELUM");
          }
        } catch (error) {
          await supabase.storage.from("housekeeping-photos").remove([path]);
          throw error;
        }
        await audit("BERSIH", "Kamar", `${room.code} · ${pick.reason}`);
        return `${room.code} selesai dibersihkan (${pick.reason}) dan menunggu QC.`;
      }
      const task = pick.task;
      if (next === "DILEWATI") {
        if (reason === "LAINNYA" && !notes.trim()) throw new Error("Keterangan wajib diisi untuk alasan Lainnya.");
        const res = await db("daily_cleaning_tasks").update({ status: "DILEWATI", checklist: {}, skip_reason: reason, notes: notes.trim() || null }).eq("id", task.id).eq("status", "BELUM").select("id");
        if (res.error || res.data?.length !== 1) throw new Error("Tugas gagal disimpan atau sudah diubah petugas lain. Muat ulang.");
        await audit("PEMBERSIHAN HARIAN", task.unit_code, DAILY_STATUS["DILEWATI"]);
        return `${task.unit_code} dilewati.`;
      }
      if (!allChecked) throw new Error("Centang semua langkah atau isi keterangan untuk langkah yang tidak dicentang.");
      if (!photo) throw new Error("Unggah foto bukti kebersihan.");
      const path = await uploadPhoto(`${me.id}/daily/${task.id}`, photo);
      try {
        const res = await db("daily_cleaning_tasks").update({ status: "SELESAI", checklist: writeChecklist(checks, stepNotes), photo_paths: [path], skip_reason: null, notes: notes.trim() || null }).eq("id", task.id).eq("status", "BELUM").select("id");
        if (res.error || res.data?.length !== 1) throw new Error("Tugas gagal disimpan atau sudah diubah petugas lain. Muat ulang.");
      } catch (error) {
        await supabase.storage.from("housekeeping-photos").remove([path]);
        throw error;
      }
      if (task.task_type === "FASILITAS") await db("facilities").update({ status: "READY" }).eq("code", task.unit_code).in("status", ["DIRTY", "CLEANING"]);
      await audit("PEMBERSIHAN HARIAN", task.unit_code, DAILY_STATUS["SELESAI"]);
      return `Pembersihan harian ${task.unit_code} selesai.`;
    },
    onSuccess: (message) => {
      toast.success(message);
      setPick(null);
      void refresh();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Gagal menyimpan."),
  });

  // Selesaikan sekaligus tugas kamar kosong, fasilitas, dan area umum hari ini.
  const bulkTasks = isToday ? activeTasks.filter((t) => t.status === "BELUM" && canBulkClean(t, today)) : [];
  const bulkIds = bulkTasks.map((t) => t.id);
  const bulk = useMutation({
    mutationFn: async () => {
      if (!canWork || !bulkIds.length) throw new Error("Tidak ada tugas yang dapat diselesaikan sekaligus.");
      const res = await db("daily_cleaning_tasks").update({ status: "SELESAI", checklist: {}, skip_reason: null }).in("id", bulkIds).eq("status", "BELUM").neq("task_type", "TERISI").eq("task_date", today).select("id");
      if (res.error || res.data?.length !== bulkIds.length) throw new Error("Sebagian tugas gagal disimpan. Muat ulang sebelum mencoba kembali.");
      const facilityCodes = bulkTasks.filter((t) => t.task_type === "FASILITAS" && t.unit_code).map((t) => String(t.unit_code));
      if (facilityCodes.length) await db("facilities").update({ status: "READY" }).in("code", facilityCodes).in("status", ["DIRTY", "CLEANING"]);
      await audit("PEMBERSIHAN HARIAN", "Selesai massal", `${bulkIds.length} tugas`);
    },
    onSuccess: () => { toast.success("Tugas kamar kosong dan area selesai ditandai."); void refresh(); },
    onError: (e) => { toast.error(e.message); void refresh(); },
  });

  const loading = me === undefined || q.isLoading;
  const unitCode = pick?.kind === "room" ? String(pick.room.code ?? "") : String(pick?.task?.unit_code ?? "");
  const dialogTitle = mode === "detail" ? unitCode : mode === "skip" ? "Lewati Pembersihan" : pick?.kind === "room" ? `Daftar periksa kebersihan — ${pick.reason}` : "Daftar periksa pembersihan harian";
  const dialogDesc =
    pick?.kind === "room"
      ? `${pick.room.code} · Lantai ${pick.room.floor} · ${pick.reason}`
      : `${pick?.task?.unit_code} · ${DAILY_TYPES[pick?.task?.task_type ?? ""] ?? ""}`;
  const setAll = () => setChecks(Object.fromEntries(steps.map((s) => [s, true])));
  const changeDate = (value: string) => {
    const next = value && value <= today ? value : today;
    void navigate({ search: (p) => ({ ...p, date: next === today ? undefined : next }), replace: true });
  };

  const priorityText = (label: string) =>
    label === "Pasca teknisi"
      ? "Perbaikan teknisi selesai. Bersihkan sebelum QC."
      : label === "Bersih ulang"
        ? "QC meminta kamar dibersihkan ulang."
        : "Kamar baru check-out / kotor. Kerjakan lebih dulu.";

  return (
    <>
      <PageHeader title="Kebersihan" description="Satu halaman untuk pembersihan harian kamar, prioritas check-out, pasca perbaikan teknisi, serta fasilitas dan area umum.">
        <Input aria-label="Tanggal" type="date" max={today} value={date} onChange={(e) => changeDate(e.target.value)} className="w-40" />
        <Button variant="outline" onClick={() => void q.refetch()}>
          <RefreshCw /> Muat ulang
        </Button>
        {canClean && isToday && (
          <Button variant="outline" disabled={prepare.isPending} onClick={() => prepare.mutate()}>
            <Sparkles /> Siapkan tugas hari ini
          </Button>
        )}
      </PageHeader>

      {!isToday && (
        <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
          Melihat riwayat {fmtDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}. Data hanya dapat dilihat.
        </p>
      )}

      {q.isError ? (
        <p role="alert" className="rounded-lg border p-4 text-destructive">
          Daftar kebersihan gagal dimuat. Coba Muat ulang.
        </p>
      ) : loading ? (
        <p className="text-sm text-muted-foreground">Memuat data kebersihan…</p>
      ) : !activeBuilding ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Belum ada gedung yang dapat Anda lihat.</p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="min-w-0">
            <Panel title="Pilih Gedung">
              {lock && <p className="mb-2 text-xs text-muted-foreground">Anda hanya dapat melihat gedung penempatan Anda.</p>}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {buildings.map((b) => {
                  const s = statsFor(b);
                  const active = b.code === activeCode;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={!!lock}
                      onClick={() => setPickedBuilding(b.code)}
                      aria-pressed={active}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-colors",
                        active ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50",
                        lock && "cursor-default",
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <b className="text-sm">{b.name}</b>
                        {s.urgent > 0 && <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground">Prioritas {s.urgent}</span>}
                      </span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {b.code} · {s.done}/{s.total} harian selesai
                      </span>
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full bg-success" style={{ width: `${s.total ? (s.done / s.total) * 100 : 0}%` }} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </Panel>
          </aside>

          <div className="min-w-0 space-y-4">
            <Panel>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">{activeBuilding.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {activeBuilding.code}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p>
                    <b>{priorityRooms.length}</b> kamar prioritas
                  </p>
                  <p className="text-muted-foreground">
                    Harian {activeStats.done}/{activeStats.total} selesai
                  </p>
                </div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-success" style={{ width: `${activeStats.total ? (activeStats.done / activeStats.total) * 100 : 0}%` }} />
              </div>
            </Panel>

            {isToday && (
              <Panel title="Prioritas — Perlu Dibersihkan" className={priorityRooms.length ? "border-destructive/40" : ""}>
                {priorityRooms.length ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {priorityRooms.map((r) => {
                      const label = reasonOf(r) || "Prioritas";
                      return (
                        <div key={r.id} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <b>{r.code}</b>
                              <span className="block text-[11px] text-muted-foreground">
                                Lantai {r.floor} · {ROOM_LABELS[r.status] ?? r.status}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground">{label}</span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{priorityText(label)}</p>
                          {canWork && (
                            <Button size="sm" className="mt-2 w-full sm:w-auto" onClick={() => openRoom(r)}>
                              <Sparkles /> Bersihkan sekarang
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Tidak ada kamar prioritas. Semua kamar check-out, pasca teknisi, dan bersih ulang sudah ditangani.</p>
                )}
              </Panel>
            )}

            {canWork && bulkIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" disabled={bulk.isPending} onClick={() => bulk.mutate()}>
                  <Sparkles /> Tandai {bulkIds.length} tugas kamar kosong &amp; area selesai
                </Button>
                <span className="text-xs text-muted-foreground">Untuk tugas harian tanpa daftar periksa khusus.</span>
              </div>
            )}

            {floorKeys.map((f) => (
              <Panel key={f} title={`Lantai ${f}`}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                  {floors.get(f)!.map((r) => {
                    const blocked = BLOCKED.includes(r.status);
                    const urgent = urgentNow(r);
                    const waiting = r.status === "WAITING_QC";
                    const task = taskOfRoom(r);
                    const routineDone = task?.status === "SELESAI";
                    const routineSkip = task?.status === "DILEWATI";
                    const roomReason = reasonOf(r);
                    const clickable = canWork
                      ? urgent || (!!task && !waiting && !blocked)
                      : !!task || urgent;
                    const routineLabel = task ? (routineDone ? "Selesai" : routineSkip ? "Dilewati" : "Belum") : (isToday ? "Tidak ada tugas" : "-");
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={!clickable}
                        onClick={() => {
                          if (canWork && urgent) openRoom(r);
                          else if (task && !urgent && (!blocked && !waiting || !isToday)) openRoutine(task);
                          else if (!isToday && urgent) toast.info("Riwayat kamar hanya dapat dilihat. Buka tugas hariannya.");
                        }}
                        className={cn(
                          "rounded-lg border p-2 text-left",
                          clickable && "cursor-pointer hover:bg-muted/40",
                          blocked
                            ? "border-dashed bg-muted text-muted-foreground"
                            : urgent
                              ? "border-destructive/40 bg-destructive/5"
                              : waiting
                                ? "border-info/40 bg-info/5"
                                : routineDone
                                  ? "border-success/30 bg-success/10"
                                  : routineSkip
                                    ? "bg-muted"
                                    : "border-warning/30 bg-warning/10",
                        )}
                      >
                        <span className="flex items-start justify-between gap-1">
                          <b className="text-sm">{r.code}</b>
                          {urgent ? (
                            <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[9px] font-semibold text-destructive-foreground">{roomReason || "Prioritas"}</span>
                          ) : waiting ? (
                            <span className="rounded-full bg-info/15 px-1.5 py-0.5 text-[9px] font-semibold">Menunggu QC</span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {blocked
                            ? (ROOM_LABELS[r.status] ?? r.status)
                            : waiting
                              ? "Menunggu QC"
                              : `Harian: ${routineLabel}`}
                        </span>
                        {task && !urgent && !waiting && !blocked && <StatusBadge value={task.status} labels={DAILY_STATUS} />}
                        {urgent && task && <span className="mt-1 block text-[10px] text-muted-foreground">Harian: {routineLabel}</span>}
                        {!task && !urgent && !waiting && !blocked && canWork && <span className="mt-1 block text-[10px] text-muted-foreground">Klik Siapkan tugas hari ini.</span>}
                      </button>
                    );
                  })}
                </div>
              </Panel>
            ))}

            <Panel title="Fasilitas & Area Umum">
              {otherTasks.length ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {otherTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={t.status === "BELUM" && !canWork && isToday}
                      onClick={() => openRoutine(t)}
                      className={cn(
                        "rounded-lg border p-2 text-left",
                        t.status === "SELESAI" ? "border-success/30 bg-success/10" : t.status === "DILEWATI" ? "bg-muted" : "cursor-pointer border-warning/30 bg-warning/10 hover:bg-muted/40",
                      )}
                    >
                      <b className="block text-sm">{t.unit_code}</b>
                      <span className="block text-[11px] text-muted-foreground">{DAILY_TYPES[t.task_type]}</span>
                      {t.task_type === "FASILITAS" && <span className="mr-1 inline-flex"><StatusBadge value={String(facilityByCode.get(String(t.unit_code))?.status ?? "READY")} labels={FACILITY_STATUS} /></span>}
                      <StatusBadge value={t.status} labels={DAILY_STATUS} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Belum ada tugas fasilitas atau area umum untuk gedung ini.</p>
              )}
            </Panel>
          </div>
        </div>
      )}

      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>{dialogDesc}</DialogDescription>
          </DialogHeader>

          {mode === "detail" ? (
            <div className="space-y-3">
              <StatusBadge value={pick?.kind === "routine" ? (pick.task.status ?? "BELUM") : "SELESAI"} labels={DAILY_STATUS} />
              {pick?.kind === "routine" && pick.task.completed_at && <p className="text-sm">Dicatat {fmtDateTime(pick.task.completed_at)}</p>}
              {pick?.kind === "routine" && pick.task.skip_reason && <p className="text-sm">Alasan: {DAILY_REASONS[pick.task.skip_reason]}</p>}
              {pick?.kind === "routine" && pick.task.notes && <p className="text-sm">{pick.task.notes}</p>}
              {detailMarks && Object.keys(detailMarks.checks).map((step) => (
                <p key={step} className="text-xs">
                  {detailMarks.checks[step] ? "✓" : "○"} {step}
                  {detailMarks.checks[step] !== true && detailMarks.notes[step] ? ` — ${detailMarks.notes[step]}` : ""}
                </p>
              ))}
              <div className="grid grid-cols-2 gap-2">
                {photoUrls.map((url) => (
                  <img key={url} src={url} alt="Foto bukti pembersihan" width={240} height={180} className="aspect-[4/3] rounded-md object-cover" />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Riwayat hanya dapat dilihat.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {mode === "work" && (
                <>
                  <Button variant="outline" size="sm" onClick={setAll}>
                    Semua sudah
                  </Button>
                  {steps.map((step) => (
                    <div key={step} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
                      <label className="flex min-h-12 items-center gap-3 rounded-lg border p-3 text-sm">
                        <Checkbox aria-label={step} checked={checks[step] ?? false} onCheckedChange={(v) => setChecks((p) => ({ ...p, [step]: v === true }))} />
                        {step}
                      </label>
                      {checks[step] !== true && (
                        <Input
                          aria-label={`Keterangan ${step}`}
                          placeholder="Keterangan (mis. barang hilang)"
                          value={stepNotes[step] ?? ""}
                          onChange={(e) => { const v = e.target.value; setStepNotes((p) => ({ ...p, [step]: v })); }}
                        />
                      )}
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground">Langkah yang tidak dicentang wajib diberi keterangan.</p>
                  <Field label="Catatan (opsional)">
                    <Textarea aria-label="Catatan pembersihan" value={notes} onChange={(e) => setNotes(e.target.value)} />
                  </Field>
                  <Field label="Foto Bukti (wajib, maks. 5 MB)" required>
                    <Input aria-label="Foto Bukti" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
                  </Field>
                </>
              )}
              {mode === "skip" && (
                <>
                  <SelectBox label="Alasan melewati" value={reason} onChange={setReason} options={opts(DAILY_REASONS)} />
                  <Field label="Keterangan" required={reason === "LAINNYA"}>
                    <Textarea aria-label="Keterangan" value={notes} onChange={(e) => setNotes(e.target.value)} />
                  </Field>
                </>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPick(null)}>
              Tutup
            </Button>
            {mode === "detail" && pick?.kind === "routine" && canWork && pick.task?.status === "BELUM" && (
              <>
                <Button variant="outline" onClick={() => openRoutine(pick.task!, "skip")}>
                  Lewati
                </Button>
                <Button onClick={() => setMode("work")}>Kerjakan</Button>
              </>
            )}
            {mode === "work" && pick?.kind === "routine" && canWork && (
              <Button variant="outline" onClick={() => openRoutine(pick.task!, "skip")}>
                Lewati
              </Button>
            )}
            {mode === "skip" && pick?.kind === "routine" && canWork && (
              <Button variant="outline" onClick={() => openRoutine(pick.task!, "work")}>
                Kembali
              </Button>
            )}
            {mode !== "detail" && (
              <Button disabled={save.isPending || (mode === "work" && (!allChecked || !photo))} onClick={() => save.mutate(mode === "skip" ? "DILEWATI" : "SELESAI")}>
                <Camera /> {save.isPending ? "Menyimpan…" : mode === "skip" ? "Simpan" : "Simpan — Selesai"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { audit } from "@/lib/db";
import { todayWIB } from "@/lib/sim";
import { periodPriceGet, periodPriceSave, refGet, refSave } from "@/lib/extras.functions";
import { CHECKLIST_KINDS, CHECKLIST_LABELS, DEFAULT_CHECKLISTS, normalizeChecklists } from "@/lib/daily-cleaning";
import { useMe } from "@/hooks/use-me";
import type { PeriodPrice, RefItem } from "@/hooks/use-refs";
import type { ChecklistKind, ChecklistLists } from "@/lib/daily-cleaning";
import { Panel } from "./kit";

/** Daftar peran: tambah peran baru, ganti nama, dan hapus peran yang tidak dipakai. */
export function RolesPanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(refGet);
  const saveFn = useServerFn(refSave);
  const canEdit = (me?.can("rbac.manage") || me?.can("master.edit")) ?? false;
  const q = useQuery({ queryKey: ["ref-lists"], queryFn: () => getFn(), staleTime: 0 });
  const [rows, setRows] = useState<RefItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState("0");
  useEffect(() => {
    if (!dirty && q.data) {
      setRows(q.data.roles ?? []);
      setRev(q.data.revs?.roles ?? "0");
    }
  }, [q.data, dirty]);
  const add = () => {
    setDirty(true);
    setRows((p) => [...p, { value: `NEW_${Date.now()}`, label: "" }]);
  };
  const remove = (i: number) => {
    setDirty(true);
    setRows((p) => p.filter((_, j) => j !== i));
  };
  const save = async () => {
    const cleaned = rows.map((x) => ({ label: x.label.trim(), value: x.value })).filter((x) => x.label);
    if (!cleaned.length) return toast.error("Daftar peran minimal satu.");
    const taken: string[] = [];
    const values = cleaned.map((x) => {
      const v = x.value.startsWith("NEW_") ? slug(x.label, taken) : x.value;
      taken.push(v);
      return { value: v, label: x.label };
    });
    if (!values.some((x) => x.value === "SUPER_ADMIN")) return toast.error("Peran Super Admin wajib ada.");
    setBusy(true);
    const res = await saveFn({ data: { kind: "roles", values, baseRev: rev } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Gagal menyimpan.");
    await audit("UBAH", "Hak Akses", `Daftar Peran · ${values.length} peran`);
    if (typeof res.rev === "string") setRev(res.rev);
    toast.success("Daftar peran tersimpan.");
    setDirty(false);
    void qc.invalidateQueries({ queryKey: ["ref-lists"] });
    void qc.invalidateQueries({ queryKey: ["me"] });
    return;
  };
  return (
    <Panel title="Daftar Peran">
      <p className="mb-3 text-sm text-muted-foreground">
        Peran yang dapat dipasang ke pengguna. Tambah peran baru, ganti nama, atau hapus peran. Peran yang masih dipakai pengguna tidak dapat dihapus. Nama peran yang diganti otomatis tampil di seluruh aplikasi; izin diatur di Matriks Hak Akses di bawah.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button onClick={add} disabled={!canEdit}><Plus /> Tambah peran</Button>
        <Button variant="outline" onClick={() => void save()} disabled={!canEdit || busy}>
          <Save /> {busy ? "Menyimpan…" : "Simpan"}
        </Button>
        {dirty && <span className="self-center text-xs text-muted-foreground">Ada perubahan belum disimpan.</span>}
      </div>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={`${r.value}-${i}`} className="flex items-center gap-2">
            <span className="w-36 shrink-0 truncate font-mono text-xs text-muted-foreground" title={r.value}>{r.value.startsWith("NEW_") ? "(baru)" : r.value}</span>
            <Input aria-label={`Nama peran ${i + 1}`} value={r.label} disabled={!canEdit} placeholder="Nama peran…" onChange={(e) => { setDirty(true); setRows((p) => p.map((x, j) => (j === i ? { ...x, label: e.target.value } : x))); }} />
            <Button size="icon-sm" variant="ghost" aria-label={`Hapus ${r.label || "peran"}`} disabled={!canEdit || r.value === "SUPER_ADMIN"} title={r.value === "SUPER_ADMIN" ? "Peran Super Admin wajib ada" : undefined} onClick={() => remove(i)}><Trash2 /></Button>
          </div>
        ))}
        {!rows.length && <p className="text-sm text-muted-foreground">{q.isLoading ? "Memuat…" : "Belum ada peran."}</p>}
      </div>
    </Panel>
  );
}

const slug = (label: string, taken: string[]) => {
  const base = label.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "ITEM";
  let v = base;
  let i = 2;
  while (taken.includes(v)) v = `${base}_${i++}`;
  return v;
};

/** Master list editor for payment methods and ID types (stored in app_settings). */
export function RefListPanel({ kind }: { kind: "pay_methods" | "id_types" }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(refGet);
  const saveFn = useServerFn(refSave);
  const canEdit = me?.can("master.edit") ?? false;
  const title = kind === "pay_methods" ? "Metode Pembayaran" : "Jenis ID";
  const q = useQuery({ queryKey: ["ref-lists"], queryFn: () => getFn(), staleTime: 0 });
  const [rows, setRows] = useState<RefItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState("0");
  useEffect(() => {
    if (!dirty && q.data) {
      setRows(kind === "pay_methods" ? q.data.pay_methods : q.data.id_types);
      setRev(q.data.revs?.[kind] ?? "0");
    }
  }, [q.data, kind, dirty]);
  const setRow = (i: number, label: string) =>
    setRows((p) => p.map((x, j) => (j === i ? { ...x, label } : x)));
  const add = () => {
    setDirty(true);
    setRows((p) => [...p, { value: `NEW_${Date.now()}`, label: "" }]);
  };
  const remove = (i: number) => {
    setDirty(true);
    setRows((p) => p.filter((_, j) => j !== i));
  };
  const save = async () => {
    const cleaned = rows.map((x) => ({ label: x.label.trim(), value: x.value })).filter((x) => x.label);
    if (!cleaned.length) return toast.error(`${title} minimal satu.`);
    const taken: string[] = [];
    const values = cleaned.map((x) => {
      const v = x.value.startsWith("NEW_") ? slug(x.label, taken) : x.value;
      taken.push(v);
      return { value: v, label: x.label };
    });
    setBusy(true);
    const res = await saveFn({ data: { kind, values, baseRev: rev } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Gagal menyimpan.");
    await audit("UBAH", "Master Data", `${title} · ${values.length} pilihan`);
    if (typeof res.rev === "string") setRev(res.rev);
    toast.success(`${title} tersimpan.`);
    setDirty(false);
    void qc.invalidateQueries({ queryKey: ["ref-lists"] });
    return;
  };
  return (
    <Panel title={title}>
      <p className="mb-3 text-sm text-muted-foreground">
        Pilihan yang tampil pada formulir reservasi dan pembayaran. Mengubah nama tidak mengubah data yang sudah tersimpan.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button onClick={add} disabled={!canEdit}><Plus /> Tambah pilihan</Button>
        <Button variant="outline" onClick={() => void save()} disabled={!canEdit || busy}>
          <Save /> {busy ? "Menyimpan…" : "Simpan"}
        </Button>
        {dirty && <span className="self-center text-xs text-muted-foreground">Ada perubahan belum disimpan.</span>}
      </div>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={`${r.value}-${i}`} className="flex items-center gap-2">
            <span className="w-36 shrink-0 truncate font-mono text-xs text-muted-foreground" title={r.value}>{r.value.startsWith("NEW_") ? "(baru)" : r.value}</span>
            <Input aria-label={`${title} ${i + 1}`} value={r.label} disabled={!canEdit} placeholder="Nama pilihan…" onChange={(e) => { setDirty(true); setRow(i, e.target.value); }} />
            <Button size="icon-sm" variant="ghost" aria-label={`Hapus ${r.label || "pilihan"}`} disabled={!canEdit} onClick={() => remove(i)}><Trash2 /></Button>
          </div>
        ))}
        {!rows.length && <p className="text-sm text-muted-foreground">{q.isLoading ? "Memuat…" : "Belum ada pilihan."}</p>}
      </div>
    </Panel>
  );
}

const CHECKLISTS_FALLBACK: ChecklistLists = DEFAULT_CHECKLISTS;

/** Master editor for cleaning checklists (stored in app_settings, one list per task type). */
export function ChecklistMastersPanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(refGet);
  const saveFn = useServerFn(refSave);
  const canEdit = me?.can("master.edit") ?? false;
  const q = useQuery({ queryKey: ["ref-lists"], queryFn: () => getFn(), staleTime: 0 });
  const [lists, setLists] = useState<ChecklistLists>(CHECKLISTS_FALLBACK);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState("0");
  const [tab, setTab] = useState<ChecklistKind>("ROOM");
  useEffect(() => {
    if (!dirty && q.data) {
      setLists(normalizeChecklists(q.data.checklists));
      setRev(q.data.revs?.checklists ?? "0");
    }
  }, [q.data, dirty]);
  const rows = lists[tab] ?? [];
  const setRows = (fn: (p: string[]) => string[]) => {
    setDirty(true);
    setLists((p) => ({ ...p, [tab]: fn(p[tab] ?? []) }));
  };
  const save = async () => {
    const cleaned = {} as ChecklistLists;
    for (const kind of CHECKLIST_KINDS) {
      const items = Array.from(new Set((lists[kind] ?? []).map((s) => s.trim()).filter(Boolean)));
      if (!items.length) {
        setTab(kind);
        return toast.error(`Daftar "${CHECKLIST_LABELS[kind]}" minimal satu langkah.`);
      }
      cleaned[kind] = items;
    }
    setBusy(true);
    const res = await saveFn({ data: { kind: "checklists", values: cleaned, baseRev: rev } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Gagal menyimpan.");
    await audit("UBAH", "Master Data", `Daftar Periksa Kebersihan · ${CHECKLIST_KINDS.reduce((n, k) => n + cleaned[k].length, 0)} langkah`);
    if (typeof res.rev === "string") setRev(res.rev);
    toast.success("Daftar periksa kebersihan tersimpan.");
    setDirty(false);
    void qc.invalidateQueries({ queryKey: ["ref-lists"] });
    return;
  };
  return (
    <Panel title="Daftar Periksa Kebersihan">
      <p className="mb-3 text-sm text-muted-foreground">
        Langkah yang dicentang petugas di halaman Kebersihan. Daftar Kamar dipakai untuk pembersihan harian kamar dan kamar prioritas. Perubahan berlaku untuk tugas yang belum selesai; riwayat lama tidak berubah. Pastikan aturan database sudah diperbarui (lihat docs/cleaning-checklist-master.sql).
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {CHECKLIST_KINDS.map((kind) => (
          <Button key={kind} size="sm" variant={tab === kind ? "default" : "outline"} onClick={() => setTab(kind)}>
            {CHECKLIST_LABELS[kind]} · {(lists[kind] ?? []).length}
          </Button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button onClick={() => setRows((p) => [...p, ""])} disabled={!canEdit || rows.length >= 30}><Plus /> Tambah langkah</Button>
        <Button variant="outline" onClick={() => void save()} disabled={!canEdit || busy}>
          <Save /> {busy ? "Menyimpan…" : "Simpan"}
        </Button>
        {dirty && <span className="self-center text-xs text-muted-foreground">Ada perubahan belum disimpan.</span>}
      </div>
      <div className="space-y-2">
        {rows.map((label, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-right text-xs text-muted-foreground">{i + 1}.</span>
            <Input
              aria-label={`${CHECKLIST_LABELS[tab]} ${i + 1}`}
              value={label}
              disabled={!canEdit}
              placeholder="Tulis langkah pemeriksaan…"
              onChange={(e) => { const v = e.target.value; setRows((p) => p.map((x, j) => (j === i ? v : x))); }}
            />
            <Button size="icon-sm" variant="ghost" aria-label={`Hapus langkah ${i + 1}`} disabled={!canEdit} onClick={() => setRows((p) => p.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
        ))}
        {!rows.length && <p className="text-sm text-muted-foreground">{q.isLoading ? "Memuat…" : "Belum ada langkah."}</p>}
      </div>
    </Panel>
  );
}

const blankRow = (): PeriodPrice => ({ id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, service_code: "", service_name: "", start_date: todayWIB(), end_date: todayWIB(), price: 0 });

/** Service price per period: overrides the base unit price on the given dates. */
export function PeriodPricesPanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(periodPriceGet);
  const saveFn = useServerFn(periodPriceSave);
  const canEdit = me?.can("master.edit") ?? false;
  const q = useQuery({ queryKey: ["period-prices"], queryFn: () => getFn(), staleTime: 0 });
  const [rows, setRows] = useState<PeriodPrice[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState("0");
  useEffect(() => {
    if (!dirty && q.data) {
      setRows(q.data.rows ?? []);
      setRev(q.data.rev ?? "0");
    }
  }, [q.data, dirty]);
  const setRow = <K extends keyof PeriodPrice>(i: number, k: K, v: PeriodPrice[K]) => {
    setDirty(true);
    setRows((p) => p.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  };
  const save = async () => {
    const bad = rows.find((x) => !x.service_code.trim() || !x.start_date || !x.end_date || x.end_date < x.start_date);
    if (bad) return toast.error("Lengkapi kode layanan dan rentang tanggal yang benar.");
    setBusy(true);
    const res = await saveFn({ data: { rows, baseRev: rev } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Gagal menyimpan.");
    await audit("UBAH", "Master Data", `Harga Layanan per Periode · ${rows.length} baris`);
    if (typeof res.rev === "string") setRev(res.rev);
    toast.success("Harga layanan per periode tersimpan.");
    setDirty(false);
    void qc.invalidateQueries({ queryKey: ["period-prices"] });
    return;
  };
  const cols = [
    { key: "service_code", header: "Kode Layanan", render: (r: PeriodPrice) => <Input aria-label="Kode layanan" className="h-8 w-32 text-xs" value={r.service_code} disabled={!canEdit} placeholder="mis. A-101 / PKT-RR" onChange={(e) => setRow(rows.indexOf(r), "service_code", e.target.value)} /> },
    { key: "service_name", header: "Nama Layanan", render: (r: PeriodPrice) => <Input aria-label="Nama layanan" className="h-8 min-w-40 text-xs" value={r.service_name} disabled={!canEdit} placeholder="Keterangan" onChange={(e) => setRow(rows.indexOf(r), "service_name", e.target.value)} /> },
    { key: "start_date", header: "Mulai", render: (r: PeriodPrice) => <Input aria-label="Tanggal mulai" type="date" className="h-8 w-36 text-xs" value={r.start_date} disabled={!canEdit} onChange={(e) => setRow(rows.indexOf(r), "start_date", e.target.value)} /> },
    { key: "end_date", header: "Selesai", render: (r: PeriodPrice) => <Input aria-label="Tanggal selesai" type="date" className="h-8 w-36 text-xs" value={r.end_date} min={r.start_date} disabled={!canEdit} onChange={(e) => setRow(rows.indexOf(r), "end_date", e.target.value)} /> },
    { key: "price", header: "Harga", render: (r: PeriodPrice) => <Input aria-label="Harga" type="number" min={0} className="h-8 w-28 text-xs" value={String(r.price)} disabled={!canEdit} onChange={(e) => setRow(rows.indexOf(r), "price", Number(e.target.value || 0))} /> },
    { key: "aksi", header: "Aksi", render: (r: PeriodPrice) => <Button size="icon-sm" variant="ghost" aria-label="Hapus baris" disabled={!canEdit} onClick={() => { setDirty(true); setRows((p) => p.filter((x) => x.id !== r.id)); }}><Trash2 /></Button> },
  ];
  return (
    <Panel title="Harga Layanan per Periode">
      <p className="mb-3 text-sm text-muted-foreground">
        Harga khusus per layanan/kamar untuk rentang tanggal tertentu (mis. musim haji atau akhir tahun). Harga ini menggantikan tarif resmi saat reservasi dibuat pada tanggal tersebut.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button onClick={() => { setDirty(true); setRows((p) => [...p, blankRow()]); }} disabled={!canEdit}><Plus /> Tambah baris</Button>
        <Button variant="outline" onClick={() => void save()} disabled={!canEdit || busy}><Save /> {busy ? "Menyimpan…" : "Simpan"}</Button>
        {dirty && <span className="self-center text-xs text-muted-foreground">Ada perubahan belum disimpan.</span>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-2.5 py-2">Kode Layanan</th><th className="px-2.5 py-2">Nama Layanan</th><th className="px-2.5 py-2">Mulai</th><th className="px-2.5 py-2">Selesai</th><th className="px-2.5 py-2">Harga</th><th className="px-2.5 py-2">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                {cols.map((c) => <td key={c.key} className="px-2.5 py-2">{c.render ? c.render(r) : String(r[c.key as keyof PeriodPrice] ?? "")}</td>)}
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-muted-foreground">{q.isLoading ? "Memuat…" : "Belum ada harga khusus. Tarif resmi unit dipakai untuk semua tanggal."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

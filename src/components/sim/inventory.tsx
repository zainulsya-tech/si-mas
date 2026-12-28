import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Eye, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { fmtDate, num, todayWIB } from "@/lib/sim";
import { inventoryOp, inventoryDocsGet } from "@/lib/extras.functions";

type InventoryOp =
  | { op: "stock_upsert"; row: StockRow }
  | { op: "stock_delete"; id: string }
  | { op: "stock_copy"; from: string; to: string }
  | { op: "receipt_create"; doc: Omit<ReceiptRow, "no"> }
  | { op: "issue_create"; doc: Omit<IssueRow, "no"> };
import { useMe } from "@/hooks/use-me";
import { cn } from "@/lib/utils";
import { CrudTable } from "./crud";
import { DataTable, Field, PageHeader, Panel, SelectBox, type Col } from "./kit";

type InvLine = { code: string; name: string; unit: string; qty: number; batch: string; expiry: string; stock_id?: string };
type StockRow = { id: string; code: string; name: string; unit: string; building_code: string; qty: number; min_qty: number; batch: string; expiry: string; note: string };
type ReceiptRow = { id: string; no: string; date: string; building_code: string; supplier: string; kind: string; note: string; by: string; created_at: string; items: InvLine[] };
type IssueRow = { id: string; no: string; date: string; requester: string; building_code: string; status: string; kind: string; note: string; by: string; created_at: string; items: InvLine[] };

type TabKey = "barang" | "stok" | "masuk" | "keluar";
const TABS: [TabKey, string][] = [["barang", "Daftar Barang"], ["stok", "Stok per Gedung"], ["masuk", "Pemasukan Barang"], ["keluar", "Pengambilan Barang"]];

const blankLine = (): InvLine => ({ code: "", name: "", unit: "", qty: 1, batch: "", expiry: "" });
const expiryStatus = (s: StockRow) => {
  if (!s.expiry) return "-";
  const days = Math.round((Date.parse(`${s.expiry}T00:00:00Z`) - Date.parse(`${todayWIB()}T00:00:00Z`)) / 86400000);
  if (days < 0) return "Kedaluwarsa";
  if (days <= 30) return "Hampir Kedaluwarsa";
  return "Aman";
};

export function InventoryPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const getFn = useServerFn(inventoryDocsGet);
  const opFn = useServerFn(inventoryOp);
  const canEdit = me?.can("inventory.edit") ?? false;
  const [tab, setTab] = useState<TabKey>("stok");
  const docsQ = useQuery({ queryKey: ["inventory-docs"], queryFn: () => getFn() });
  const docs = docsQ.data ?? { stock: [] as StockRow[], receipts: [] as ReceiptRow[], issues: [] as IssueRow[] };
  const buildingsQ = useQuery({ queryKey: ["buildings", "options"], queryFn: () => fetchAll(() => db("buildings").select("id,code,name").order("code")) });
  const itemsQ = useQuery({ queryKey: ["inventory_items", "list"], queryFn: () => fetchAll(() => db("inventory_items").select("*").order("code")) });
  const buildings = (buildingsQ.data ?? []) as Row[];
  const bOpts = buildings.map((b) => ({ value: String(b.code), label: `${b.code} — ${b.name}` }));
  const bName = (code: string) => buildings.find((b) => b.code === code || b.id === code)?.name ?? code ?? "-";
  const items = (itemsQ.data ?? []) as Row[];

  const [stockEdit, setStockEdit] = useState<StockRow | null | "new">(null);
  const [stockForm, setStockForm] = useState<StockRow>({ id: "", code: "", name: "", unit: "", building_code: "", qty: 0, min_qty: 0, batch: "", expiry: "", note: "" });
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");
  const [copyTo, setCopyTo] = useState("");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [detail, setDetail] = useState<ReceiptRow | IssueRow | null>(null);
  const [busy, setBusy] = useState(false);

  const saveDoc = async (op: InventoryOp): Promise<{ no?: string; count?: number }> => {
    const res = await opFn({ data: op as never });
    if (!res.ok) throw new Error(res.error ?? "Gagal menyimpan.");
    return { ...(typeof res.no === "string" ? { no: res.no } : {}), ...(typeof res.count === "number" ? { count: res.count } : {}) };
  };
  const reload = () => void qc.invalidateQueries({ queryKey: ["inventory-docs"] });

  const inOut = useMemo(() => {
    const map = new Map<string, { masuk: number; keluar: number }>();
    const key = (code: string, b: string) => `${b}::${code}`;
    for (const r of docs.receipts) for (const l of r.items) {
      const k = key(l.code, r.building_code);
      const x = map.get(k) ?? { masuk: 0, keluar: 0 };
      x.masuk += Number(l.qty ?? 0);
      map.set(k, x);
    }
    for (const r of docs.issues) for (const l of r.items) {
      const k = key(l.code, r.building_code);
      const x = map.get(k) ?? { masuk: 0, keluar: 0 };
      x.keluar += Number(l.qty ?? 0);
      map.set(k, x);
    }
    return map;
  }, [docs]);

  // Stock per building
  const openStock = (r: StockRow | null) => {
    setStockForm(r ? { ...r } : { id: crypto.randomUUID(), code: "", name: "", unit: "", building_code: String(buildings[0]?.code ?? ""), qty: 0, min_qty: 0, batch: "", expiry: "", note: "" });
    setStockEdit(r ?? "new");
  };
  const saveStock = async () => {
    if (!stockForm.code.trim() || !stockForm.name.trim() || !stockForm.building_code) return toast.error("Lengkapi kode, nama barang, dan gedung.");
    setBusy(true);
    try {
      const isNew = stockEdit === "new";
      await saveDoc({ op: "stock_upsert", row: stockForm });
      await audit(isNew ? "TAMBAH" : "UBAH", "Stok Inventaris", `${stockForm.code} · ${stockForm.building_code} · ${stockForm.qty}`);
      toast.success("Stok per gedung tersimpan.");
      setStockEdit(null);
      reload();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyimpan."); }
    setBusy(false);
    return;
  };
  const removeStock = async (r: StockRow) => {
    setBusy(true);
    try {
      await saveDoc({ op: "stock_delete", id: r.id });
      await audit("HAPUS", "Stok Inventaris", `${r.code} · ${r.building_code}`);
      toast.success("Stok dihapus.");
      reload();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menghapus."); }
    setBusy(false);
    return;
  };
  const copyStock = async () => {
    if (!copyFrom || !copyTo || copyFrom === copyTo) return toast.error("Pilih gedung asal dan gedung tujuan yang berbeda.");
    setBusy(true);
    try {
      const res = await saveDoc({ op: "stock_copy", from: copyFrom, to: copyTo });
      const n = res.count ?? 0;
      await audit("TAMBAH", "Stok Inventaris", `Salin ${n} barang dari ${copyFrom} ke ${copyTo}`);
      toast.success(`${n} barang disalin ke gedung tujuan.`);
      setCopyOpen(false);
      reload();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyalin."); }
    setBusy(false);
    return;
  };

  const stockCols: Col[] = [
    { key: "code", header: "Kode Barang" },
    { key: "name", header: "Nama Barang" },
    { key: "unit", header: "Satuan" },
    { key: "building_code", header: "Gedung", render: (r) => bName(r.building_code) },
    { key: "qty", header: "Sisa Stok", render: (r) => <span className={Number(r.qty) <= Number(r.min_qty) ? "font-bold text-destructive" : "font-semibold"}>{num(r.qty)} {r.unit}</span> },
    { key: "in", header: "Masuk", render: (r) => num(inOut.get(`${r.building_code}::${r.code}`)?.masuk ?? 0) },
    { key: "out", header: "Keluar", render: (r) => num(inOut.get(`${r.building_code}::${r.code}`)?.keluar ?? 0) },
    { key: "batch", header: "Batch", render: (r) => r.batch || "-" },
    { key: "expiry", header: "Tgl. Kedaluwarsa", render: (r) => (r.expiry ? fmtDate(r.expiry) : "-") },
    { key: "status", header: "Status", render: (r) => { const s = expiryStatus(r); return <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", s === "Kedaluwarsa" ? "border-destructive/30 bg-destructive/10 text-destructive" : s === "Hampir Kedaluwarsa" ? "border-warning/40 bg-warning/20 text-accent-foreground" : "border-success/30 bg-success/15 text-success")}>{s === "Aman" ? "Stok Aman" : s}</span>; } },
    ...(canEdit ? [{ key: "aksi", header: "Aksi", className: "text-right", render: (r: Row) => <div className="flex justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => openStock(r)}><Pencil /> Ubah</Button><Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => void removeStock(r)}><Trash2 /> Hapus</Button></div> }] : []),
  ];

  const receiptCols: Col[] = [
    { key: "no", header: "No. Pemasukan" }, { key: "date", header: "Tanggal Masuk", render: (r) => fmtDate(r.date) },
    { key: "building_code", header: "Gedung", render: (r) => bName(r.building_code) }, { key: "supplier", header: "Pemasok" },
    { key: "kind", header: "Jenis" }, { key: "total", header: "Total Jumlah", render: (r) => num((r.items as InvLine[]).reduce((s, x) => s + Number(x.qty ?? 0), 0)) },
    { key: "note", header: "Keterangan", render: (r) => r.note || "-" }, { key: "by", header: "Dibuat Oleh", render: (r) => r.by || "-" },
    { key: "aksi", header: "Aksi", render: (r) => <Button size="sm" variant="ghost" onClick={() => setDetail(r)}><Eye /> Lihat</Button> },
  ];
  const issueCols: Col[] = [
    { key: "no", header: "No. Pengambilan" }, { key: "date", header: "Tanggal", render: (r) => fmtDate(r.date) },
    { key: "requester", header: "Nama Pemohon" }, { key: "building_code", header: "Unit / Gedung", render: (r) => bName(r.building_code) },
    { key: "status", header: "Status" }, { key: "kind", header: "Jenis" },
    { key: "total", header: "Total Jumlah", render: (r) => num((r.items as InvLine[]).reduce((s, x) => s + Number(x.qty ?? 0), 0)) },
    { key: "note", header: "Keterangan", render: (r) => r.note || "-" }, { key: "by", header: "Dibuat Oleh", render: (r) => r.by || "-" },
    { key: "aksi", header: "Aksi", render: (r) => <Button size="sm" variant="ghost" onClick={() => setDetail(r)}><Eye /> Lihat</Button> },
  ];

  return (
    <>
      <PageHeader title="Inventaris" description="Barang, stok per gedung, pemasukan, dan pengambilan barang operasional" />
      <div className="mb-3 flex flex-wrap gap-1 rounded-lg border bg-card p-1">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={cn("cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors", tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>{l}</button>
        ))}
      </div>
      {tab === "barang" && (
        <CrudTable cfg={{
          table: "inventory_items", entity: "Barang", title: "Inventaris", docPrefix: "INV", orderBy: "code",
          canWrite: canEdit, canDelete: me?.can("inventory.delete") ?? false,
          exportRows: (rs) => ({ headers: ["Kode", "Nama Barang", "Kategori", "Stok", "Satuan", "Stok Minimum", "Lokasi", "Kondisi"], values: rs.map((r) => [r.code, r.name, r.category, Number(r.qty ?? 0), r.unit ?? "", Number(r.min_qty ?? 0), r.location ?? "", r.condition ?? ""]) }),
          cols: [
            { key: "code", header: "Kode" }, { key: "name", header: "Nama Barang" }, { key: "category", header: "Kategori" },
            { key: "stock", header: "Stok", render: (r) => <span className={Number(r.qty) <= Number(r.min_qty) ? "font-bold text-destructive" : ""}>{r.qty} {r.unit}</span> },
            { key: "min_qty", header: "Stok Minimum" }, { key: "location", header: "Lokasi" }, { key: "condition", header: "Kondisi" },
          ],
          fields: [
            { name: "code", label: "Kode", required: true }, { name: "name", label: "Nama Barang", required: true }, { name: "category", label: "Kategori", required: true },
            { name: "unit", label: "Satuan", required: true }, { name: "qty", label: "Jumlah", type: "number", def: "0" }, { name: "min_qty", label: "Stok Minimum", type: "number", def: "0" },
            { name: "location", label: "Lokasi" }, { name: "condition", label: "Kondisi", type: "select", options: ["Baik", "Perlu Perbaikan", "Rusak"].map((value) => ({ value, label: value })), def: "Baik" },
          ],
          searchText: (r) => `${r.code} ${r.name} ${r.category} ${r.location}`,
          filters: [{ label: "Kondisi", options: ["Baik", "Perlu Perbaikan", "Rusak"].map((value) => ({ value, label: value })), get: (r) => r.condition }],
          nameOf: (r) => r.name,
        }} />
      )}
      {tab === "stok" && (
        <Panel>
          <div className="mb-3 flex flex-wrap gap-2">
            {canEdit && <Button onClick={() => openStock(null)}><Plus /> Tambah Stok</Button>}
            {canEdit && <Button variant="outline" onClick={() => { setCopyFrom(""); setCopyTo(""); setCopyOpen(true); }}><Copy /> Salin dari Gedung</Button>}
            <span className="self-center text-xs text-muted-foreground">Stok awal, masuk, dan keluar dihitung per gedung dan batch.</span>
          </div>
          <DataTable cols={stockCols} rows={docs.stock} loading={docsQ.isLoading} error={docsQ.isError} onReload={reload} empty="Belum ada stok per gedung." />
        </Panel>
      )}
      {tab === "masuk" && (
        <Panel>
          <div className="mb-3 flex flex-wrap gap-2">{canEdit && <Button onClick={() => setReceiptOpen(true)}><Plus /> Tambah Pemasukan</Button>}</div>
          <DataTable cols={receiptCols} rows={docs.receipts} loading={docsQ.isLoading} error={docsQ.isError} onReload={reload} empty="Belum ada pemasukan barang." />
        </Panel>
      )}
      {tab === "keluar" && (
        <Panel>
          <div className="mb-3 flex flex-wrap gap-2">{canEdit && <Button onClick={() => setIssueOpen(true)}><Plus /> Tambah Pengambilan</Button>}</div>
          <DataTable cols={issueCols} rows={docs.issues} loading={docsQ.isLoading} error={docsQ.isError} onReload={reload} empty="Belum ada pengambilan barang." />
        </Panel>
      )}

      {/* Stock editor */}
      <Dialog open={stockEdit !== null} onOpenChange={(o) => !o && setStockEdit(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{stockEdit === "new" ? "Tambah Stok" : "Ubah Stok"}</DialogTitle><DialogDescription>Stok barang pada satu gedung. Batch dan tanggal kedaluwarsa bersifat opsional.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Kode Barang" required><Input value={stockForm.code} onChange={(e) => setStockForm({ ...stockForm, code: e.target.value })} /></Field>
            <Field label="Nama Barang" required><Input value={stockForm.name} onChange={(e) => setStockForm({ ...stockForm, name: e.target.value })} /></Field>
            <Field label="Satuan"><Input value={stockForm.unit} placeholder="mis. pcs / kg" onChange={(e) => setStockForm({ ...stockForm, unit: e.target.value })} /></Field>
            <Field label="Gedung" required><SelectBox label="Gedung" value={stockForm.building_code} onChange={(v) => setStockForm({ ...stockForm, building_code: v })} options={bOpts} /></Field>
            <Field label="Stok Awal / Jumlah" required><Input type="number" min={0} value={String(stockForm.qty)} onChange={(e) => setStockForm({ ...stockForm, qty: Number(e.target.value || 0) })} /></Field>
            <Field label="Stok Minimum"><Input type="number" min={0} value={String(stockForm.min_qty)} onChange={(e) => setStockForm({ ...stockForm, min_qty: Number(e.target.value || 0) })} /></Field>
            <Field label="Batch"><Input value={stockForm.batch} onChange={(e) => setStockForm({ ...stockForm, batch: e.target.value })} /></Field>
            <Field label="Tgl. Kedaluwarsa"><Input type="date" value={stockForm.expiry} onChange={(e) => setStockForm({ ...stockForm, expiry: e.target.value })} /></Field>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setStockEdit(null)}>Batal</Button><Button disabled={busy} onClick={() => void saveStock()}><Save /> Simpan</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Copy stock between buildings */}
      <Dialog open={copyOpen} onOpenChange={setCopyOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Salin Stok dari Gedung</DialogTitle><DialogDescription>Semua barang dari gedung asal disalin ke gedung tujuan. Barang yang sudah ada di tujuan tidak ditimpa.</DialogDescription></DialogHeader>
          <div className="grid gap-3">
            <Field label="Gedung Asal" required><SelectBox label="Gedung Asal" value={copyFrom} onChange={setCopyFrom} options={bOpts} placeholder="Pilih gedung" /></Field>
            <Field label="Gedung Tujuan" required><SelectBox label="Gedung Tujuan" value={copyTo} onChange={setCopyTo} options={bOpts} placeholder="Pilih gedung" /></Field>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCopyOpen(false)}>Batal</Button><Button disabled={busy} onClick={() => void copyStock()}><Copy /> Salin</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {receiptOpen && <TransDialog kind="masuk" items={items} buildings={bOpts} stock={docs.stock} by={me?.fullName ?? ""} onClose={() => setReceiptOpen(false)} onSave={async (doc) => {
        setBusy(true);
        try {
          const res = await saveDoc({ op: "receipt_create", doc: doc as never });
          await audit("TAMBAH", "Pemasukan Barang", `${res.no ?? ""} · ${doc.items.length} jenis`);
          toast.success(`Pemasukan ${res.no ?? ""} tersimpan.`);
          setReceiptOpen(false);
          reload();
        } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyimpan."); }
        setBusy(false);
      }} />}
      {issueOpen && <TransDialog kind="keluar" items={items} buildings={bOpts} stock={docs.stock} by={me?.fullName ?? ""} onClose={() => setIssueOpen(false)} onSave={async (doc) => {
        setBusy(true);
        try {
          const res = await saveDoc({ op: "issue_create", doc: doc as never });
          await audit("TAMBAH", "Pengambilan Barang", `${res.no ?? ""} · ${doc.items.length} jenis`);
          toast.success(`Pengambilan ${res.no ?? ""} tersimpan.`);
          setIssueOpen(false);
          reload();
        } catch (e) { toast.error(e instanceof Error ? e.message : "Gagal menyimpan."); }
        setBusy(false);
      }} />}

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{detail?.no}</DialogTitle><DialogDescription>{detail ? fmtDate(detail.date) : ""} · {detail ? bName(detail.building_code) : ""}</DialogDescription></DialogHeader>
          {detail && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                {"supplier" in detail && <span>Pemasok<br /><b>{detail.supplier || "-"}</b></span>}
                {"requester" in detail && <span>Pemohon<br /><b>{detail.requester || "-"}</b></span>}
                {"status" in detail && <span>Status<br /><b>{detail.status}</b></span>}
                <span>Jenis<br /><b>{detail.kind || "-"}</b></span><span>Dibuat oleh<br /><b>{detail.by || "-"}</b></span>
              </div>
              <DataTable cols={[{ key: "code", header: "Kode" }, { key: "name", header: "Nama Barang" }, { key: "unit", header: "Satuan" }, { key: "qty", header: "Jumlah" }, { key: "batch", header: "Batch", render: (r) => r.batch || "-" }, { key: "expiry", header: "Kedaluwarsa", render: (r) => (r.expiry ? fmtDate(r.expiry) : "-") }]} rows={detail.items} />
              {detail.note && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{detail.note}</p>}
            </div>
          )}
          <DialogFooter><Button onClick={() => setDetail(null)}>Tutup</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TransDialog({ kind, items, buildings, stock, by, onClose, onSave }: {
  kind: "masuk" | "keluar";
  items: Row[];
  buildings: { value: string; label: string }[];
  stock: StockRow[];
  by: string;
  onClose: () => void;
  onSave: (doc: Omit<ReceiptRow, "no"> & Omit<IssueRow, "no">) => Promise<void>;
}) {
  const isIn = kind === "masuk";
  const [date, setDate] = useState(todayWIB());
  const [building, setBuilding] = useState("");
  const [party, setParty] = useState("");
  const [jenis, setJenis] = useState(isIn ? "Pembelian" : "Operasional");
  const [status, setStatus] = useState("Draft");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<InvLine[]>([blankLine()]);
  const [busy, setBusy] = useState(false);

  const setLine = (i: number, patch: Partial<InvLine>) => setLines((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const stockFor = (building_code: string) => stock.filter((s) => s.building_code === building_code);
  const submit = async () => {
    if (busy) return;
    const clean = lines.filter((l) => l.code.trim() && Number(l.qty) > 0).map((l) => ({ ...l, qty: Number(l.qty) }));
    if (!building) return toast.error("Pilih gedung.");
    if (isIn && !party.trim()) return toast.error("Isi nama pemasok.");
    if (!isIn && !party.trim()) return toast.error("Isi nama pemohon.");
    if (!clean.length) return toast.error("Tambahkan minimal satu barang dengan jumlah lebih dari nol.");
    const base = {
      id: crypto.randomUUID(), date, building_code: building, kind: jenis, note,
      by, created_at: new Date().toISOString(), items: clean,
    };
    const doc = isIn
      ? { ...base, supplier: party, requester: "", status: "" }
      : { ...base, supplier: "", requester: party, status };
    setBusy(true);
    try {
      await onSave(doc as Omit<ReceiptRow, "no"> & Omit<IssueRow, "no">);
    } finally {
      setBusy(false);
    }
    return;
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{isIn ? "Tambah Pemasukan Barang" : "Tambah Pengambilan Barang"}</DialogTitle>
          <DialogDescription>{isIn ? "Barang masuk menambah stok gedung yang dipilih." : "Barang keluar mengurangi stok gedung yang dipilih."}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={isIn ? "Tanggal Masuk" : "Tanggal"} required><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Gedung" required><SelectBox label="Gedung" value={building} onChange={(v) => { setBuilding(v); setLines([blankLine()]); }} options={buildings} placeholder="Pilih gedung" /></Field>
          <Field label={isIn ? "Pemasok" : "Nama Pemohon"} required><Input value={party} onChange={(e) => setParty(e.target.value)} /></Field>
          <Field label="Jenis"><Input value={jenis} onChange={(e) => setJenis(e.target.value)} /></Field>
          {!isIn && <Field label="Status"><SelectBox label="Status" value={status} onChange={setStatus} options={["Draft", "Diserahkan", "Ditolak"].map((v) => ({ value: v, label: v }))} /></Field>}
          <Field label="Keterangan" className="sm:col-span-2 lg:col-span-3"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-2 py-2">{isIn ? "Barang" : "Barang (dari stok gedung)"}</th><th className="px-2 py-2">Nama</th><th className="px-2 py-2">Satuan</th><th className="px-2 py-2">Jumlah</th><th className="px-2 py-2">Batch</th><th className="px-2 py-2">Kedaluwarsa</th><th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} className="border-t">
                  <td className="px-2 py-2">
                    {isIn ? (
                      <SelectBox label={`Barang ${i + 1}`} className="h-8 w-44 text-xs" value={l.code} onChange={(v) => { const it = items.find((x) => String(x.code) === v); setLine(i, { code: v, name: it ? String(it.name) : l.name, unit: it ? String(it.unit ?? "") : l.unit }); }} options={items.map((x) => ({ value: String(x.code), label: `${x.code} — ${x.name}` }))} placeholder="Pilih barang" />
                    ) : (
                      <SelectBox label={`Stok ${i + 1}`} className="h-8 w-56 text-xs" value={l.stock_id ?? ""} onChange={(v) => { const s = stockFor(building).find((x) => x.id === v); if (s) setLine(i, { stock_id: s.id, code: s.code, name: s.name, unit: s.unit, batch: s.batch, expiry: s.expiry }); }} options={stockFor(building).filter((s) => Number(s.qty) > 0).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}${s.batch ? ` (${s.batch})` : ""} · sisa ${s.qty}` }))} placeholder={building ? "Pilih stok" : "Pilih gedung dulu"} />
                    )}
                  </td>
                  <td className="px-2 py-2"><Input className="h-8 min-w-32 text-xs" value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} /></td>
                  <td className="px-2 py-2"><Input className="h-8 w-20 text-xs" value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} /></td>
                  <td className="px-2 py-2"><Input className="h-8 w-20 text-xs" type="number" min={1} value={String(l.qty)} onChange={(e) => setLine(i, { qty: Number(e.target.value || 0) })} /></td>
                  <td className="px-2 py-2"><Input className="h-8 w-24 text-xs" value={l.batch} disabled={!isIn} onChange={(e) => setLine(i, { batch: e.target.value })} /></td>
                  <td className="px-2 py-2"><Input className="h-8 w-36 text-xs" type="date" value={l.expiry} disabled={!isIn} onChange={(e) => setLine(i, { expiry: e.target.value })} /></td>
                  <td className="px-2 py-2"><Button size="icon-sm" variant="ghost" aria-label="Hapus baris" onClick={() => setLines((p) => p.filter((_, j) => j !== i))}><Trash2 /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button variant="outline" size="sm" className="self-start" onClick={() => setLines((p) => [...p, blankLine()])}><Plus /> Tambah baris</Button>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={busy} onClick={() => void submit()}><Save /> {busy ? "Menyimpan…" : "Simpan"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

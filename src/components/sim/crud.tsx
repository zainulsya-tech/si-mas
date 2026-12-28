import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Printer, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { todayWIB } from "@/lib/sim";
import { DataTable, Field, PrintHeader, SelectBox, docNo, type Col, type Opt } from "./kit";
import { useExportPreview } from "./export-preview";

export type FieldDef = {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "textarea" | "date";
  options?: Opt[];
  required?: boolean;
  placeholder?: string;
  def?: string;
  full?: boolean;
};

export type CrudConfig = {
  table: string;
  /** Singular name shown in dialogs and the audit trail, e.g. "Kamar". */
  entity: string;
  select?: string;
  orderBy: string;
  cols: Col[];
  fields: FieldDef[];
  searchText: (r: Row) => string;
  filters?: { label: string; options: Opt[]; get: (r: Row) => string }[];
  canWrite: boolean;
  canDelete: boolean;
  nameOf: (r: Row) => string;
  rowActions?: (r: Row) => ReactNode;
  /** Judul dokumen saat cetak; bawaan memakai nama entitas. */
  title?: string;
  /** Awalan nomor dokumen cetak, contoh: MTC. */
  docPrefix?: string;
  /** Kolom ekspor Excel dan cetak. Bila ada, tombol ekspor dan cetak tampil. */
  exportRows?: (rows: Row[]) => { headers: string[]; values: (string | number)[][] };
  /** Dipanggil setelah data berhasil disimpan; dipakai untuk menyelaraskan status unit terkait. */
  afterSave?: (row: Row, mode: "insert" | "update") => Promise<void> | void;
};

const ALL = "__ALL__";

export function CrudTable({ cfg }: { cfg: CrudConfig }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [cfg.table, "list"],
    queryFn: () => fetchAll(() => db(cfg.table).select(cfg.select ?? "*").order(cfg.orderBy)),
  });
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<string[]>([]);
  const [editing, setEditing] = useState<Row | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const { openExcel, openPdf } = useExportPreview();

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (q.data ?? []).filter(
      (r) =>
        (!s || cfg.searchText(r).toLowerCase().includes(s)) &&
        (cfg.filters ?? []).every((f, i) => {
          const v = filters[i];
          return !v || v === ALL || f.get(r) === v;
        }),
    );
  }, [q.data, search, filters, cfg]);

  const reload = () => {
    void qc.invalidateQueries({ queryKey: [cfg.table] });
    void qc.invalidateQueries({ queryKey: ["counts"] });
  };

  const startEdit = (r: Row | null) => {
    const init: Record<string, string> = {};
    for (const f of cfg.fields) {
      const v = r ? r[f.name] : f.def;
      init[f.name] = v === null || v === undefined ? "" : String(v);
    }
    setForm(init);
    setEditing(r);
    setOpen(true);
  };

  const save = async () => {
    const payload: Row = {};
    for (const f of cfg.fields) {
      const raw = (form[f.name] ?? "").trim();
      if (f.required && !raw) {
        toast.error(`${f.label} wajib diisi.`);
        return;
      }
      payload[f.name] = f.name === "active" ? raw === "true" : f.type === "number" ? Number(raw || 0) : raw === "" ? null : raw;
      if (f.type === "number" && Number.isNaN(payload[f.name])) {
        toast.error(`${f.label} harus berupa angka.`);
        return;
      }
    }
    setSaving(true);
    const res = editing
      ? await db(cfg.table).update(payload).eq("id", editing["id"])
      : await db(cfg.table).insert(payload);
    setSaving(false);
    if (res.error) {
      toast.error(
        res.error.code === "23505"
          ? "Kode/nama sudah dipakai."
          : "Gagal menyimpan. Periksa hak akses Anda.",
      );
      return;
    }
    if (cfg.afterSave) {
      try {
        await cfg.afterSave({ ...editing, ...payload }, editing ? "update" : "insert");
      } catch (e) {
        console.error("afterSave failed", e);
      }
    }
    void audit(editing ? "UBAH" : "TAMBAH", cfg.entity, cfg.nameOf({ ...editing, ...payload }));
    toast.success(`${cfg.entity} tersimpan.`);
    setOpen(false);
    reload();
  };

  const remove = async () => {
    if (!toDelete) return;
    const res = await db(cfg.table).delete().eq("id", toDelete["id"]).select("id");
    if (res.error || (res.data ?? []).length === 0) {
      toast.error(
        res.error?.code === "23503"
          ? "Tidak bisa dihapus karena masih dipakai data lain."
          : "Gagal menghapus. Periksa hak akses Anda.",
      );
    } else {
      void audit("HAPUS", cfg.entity, cfg.nameOf(toDelete));
      toast.success(`${cfg.entity} dihapus.`);
      reload();
    }
    setToDelete(null);
  };

  const cols: Col[] = [
    ...cfg.cols,
    ...(cfg.canWrite || cfg.canDelete || cfg.rowActions
      ? [
          {
            key: "__aksi",
            header: "Aksi",
            className: "text-right",
            render: (r: Row) => (
              <div className="flex justify-end gap-1">
                {cfg.rowActions?.(r)}
                {cfg.canWrite && (
                  <Button variant="ghost" size="sm" onClick={() => startEdit(r)}>
                    <Pencil /> Ubah
                  </Button>
                )}
                {cfg.canDelete && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setToDelete(r)}
                  >
                    <Trash2 /> Hapus
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  const exportSheet = () => {
    if (!cfg.exportRows) return null;
    const { headers, values } = cfg.exportRows(rows);
    return {
      title: cfg.title ?? cfg.entity,
      filename: `${cfg.entity.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${todayWIB()}.xlsx`,
      doc: docNo(cfg.docPrefix ?? "DATA"),
      sections: [{ headers, rows: values }],
    };
  };

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center gap-2">
        <div className="relative min-w-[150px] flex-1 sm:min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Cari…"
            aria-label="Cari"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {(cfg.filters ?? []).map((f, i) => (
          <SelectBox
            key={f.label}
            className="w-full min-w-0 sm:w-44"
            label={f.label}
            value={filters[i] ?? ALL}
            onChange={(v) => setFilters((p) => Object.assign([...p], { [i]: v }))}
            options={[{ value: ALL, label: `${f.label}: Semua` }, ...f.options]}
          />
        ))}
        {(cfg.filters?.length ?? 0) > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              setSearch("");
              setFilters([]);
            }}
          >
            Reset filter
          </Button>
        )}
        {cfg.canWrite && (
          <Button onClick={() => startEdit(null)}>
            <Plus /> Tambah
          </Button>
        )}
        {cfg.exportRows && (
          <Button
            variant="outline"
            onClick={() => {
              const s = exportSheet();
              if (s) openPdf(s);
            }}
          >
            <Printer /> Cetak PDF
          </Button>
        )}
        {cfg.exportRows && (
          <Button
            variant="outline"
            disabled={q.isLoading || q.isError || rows.length === 0}
            onClick={() => {
              const s = exportSheet();
              if (s) openExcel(s);
            }}
          >
            <Download /> Unduh Excel
          </Button>
        )}
      </div>
      {cfg.exportRows && <PrintHeader title={cfg.title ?? cfg.entity} doc={docNo(cfg.docPrefix ?? "DATA")} />}
      <DataTable cols={cols} rows={rows} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah" : "Tambah"} {cfg.entity}
            </DialogTitle>
            <DialogDescription>Lengkapi data lalu simpan.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cfg.fields.map((f) => (
              <Field
                key={f.name}
                label={f.label}
                required={f.required ?? false}
                className={f.full || f.type === "textarea" ? "sm:col-span-2" : ""}
              >
                {f.type === "select" ? (
                  <SelectBox
                    label={f.label}
                    value={form[f.name] ?? ""}
                    onChange={(v) => setForm((p) => ({ ...p, [f.name]: v }))}
                    options={f.options ?? []}
                  />
                ) : f.type === "textarea" ? (
                  <Textarea
                    aria-label={f.label}
                    value={form[f.name] ?? ""}
                    placeholder={f.placeholder}
                    onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                  />
                ) : (
                  <Input
                    aria-label={f.label}
                    type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                    value={form[f.name] ?? ""}
                    placeholder={f.placeholder}
                    onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.value }))}
                  />
                )}
              </Field>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus {cfg.entity}?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete ? cfg.nameOf(toDelete) : ""} akan dihapus. Tindakan ini tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()}>Hapus</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

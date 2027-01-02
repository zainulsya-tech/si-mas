import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, KeyRound, MonitorOff, Pencil, Plus, Save, ShieldCheck, Trash2, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { adminCreateUser, adminDeleteUser, adminRevokeUserSessions, adminUpdateUser, adminUserMeta } from "@/lib/admin.functions";
import { audit, db, fetchAll, type Row } from "@/lib/db";
import { supabase } from "@/integrations/supabase/client";
import { ALL_PERMS, LOCKED_PERMS, PERM_GROUPS, USER_TYPES, addDays, defaultPermsOf, fmtDateTime, isoDateWIB, roleLabel, todayWIB } from "@/lib/sim";
import { IDENTITY_SETTING_DEFAULTS } from "@/lib/app-identity";
import { useMe } from "@/hooks/use-me";
import { useRefLists } from "@/hooks/use-refs";
import { RolesPanel } from "./ref-masters";
import { DataTable, Field, PageHeader, Panel, SelectBox, StatusBadge } from "./kit";

type UserForm = { username: string; fullName: string; nip: string; phone: string; buildingCode: string; zoneCode: string; roles: string[]; userType: string; mustChangePassword: boolean; password: string; active: boolean };
const blankUser: UserForm = { username: "", fullName: "", nip: "", phone: "", buildingCode: "ALL", zoneCode: "ALL", roles: [], userType: "LOCAL", mustChangePassword: false, password: "", active: true };
export function UsersPage() {
  const { data: me } = useMe(); const { roles: roleList } = useRefLists(); const qc = useQueryClient(); const createFn = useServerFn(adminCreateUser); const updateFn = useServerFn(adminUpdateUser); const deleteFn = useServerFn(adminDeleteUser); const metaFn = useServerFn(adminUserMeta);
  const metaQ = useQuery({ queryKey: ["admin-user-meta"], queryFn: () => metaFn(), enabled: !!me?.can("users.view") });
  const metaOf = (id: string) => metaQ.data?.[id] ?? { userType: "LOCAL", mustChangePassword: false };
  const [editing, setEditing] = useState<Row | null>(null); const [form, setForm] = useState(blankUser); const [open, setOpen] = useState(false); const [deleting, setDeleting] = useState<Row | null>(null);
  const canManageUsers = !!me?.can("users.manage");
  const q = useQuery({ queryKey: ["admin-users", canManageUsers], enabled: !!me, queryFn: async () => {
    const [profiles, roles] = await Promise.all([
      // Nomor telepon hanya dibaca pengelola pengguna; izin lihat saja memakai daftar tanpa telepon.
      canManageUsers ? fetchAll(() => db("profiles").select("*").order("username")) : fetchAll(() => supabase.rpc("staff_directory")),
      fetchAll(() => db("user_roles").select("user_id,role")),
    ]);
    return profiles.map((p) => ({ ...p, user_roles: roles.filter((r) => r.user_id === p.id) }));
  } });
  const buildingsQ = useQuery({ queryKey: ["buildings", "options"], queryFn: () => fetchAll(() => db("buildings").select("id,code,name").order("code")) });
  const buildingOpts = [{ value: "ALL", label: "Semua gedung" }, ...(buildingsQ.data ?? []).map((b) => ({ value: String(b.code), label: `${b.code} — ${b.name}` }))];
  const zonesQ = useQuery({ queryKey: ["zones", "options"], queryFn: () => fetchAll(() => db("zones").select("id,code,name").order("code")) });
  const zoneOpts = [{ value: "ALL", label: "Semua zona" }, ...(zonesQ.data ?? []).map((z) => ({ value: String(z.code), label: `${z.code} — ${z.name}` }))];
  const requests = useQuery({ queryKey: ["account-requests"], queryFn: () => fetchAll(() => db("account_requests").select("*").order("created_at", { ascending: false }).limit(50)) });
  const done = (result: { ok: boolean; error?: string }, message: string) => { if (!result.ok) { toast.error(result.error ?? "Tindakan gagal."); return; } toast.success(message); setOpen(false); setDeleting(null); void qc.invalidateQueries({ queryKey: ["admin-users"] }); return; };
  const create = useMutation({ mutationFn: createFn, onSuccess: (r) => done(r, "Akun pengguna berhasil dibuat."), onError: () => toast.error("Akun gagal dibuat.") });
  const update = useMutation({ mutationFn: updateFn, onSuccess: (r) => done(r, "Akun pengguna berhasil diperbarui."), onError: () => toast.error("Perubahan gagal disimpan.") });
  const remove = useMutation({ mutationFn: deleteFn, onSuccess: (r) => done(r, "Akun pengguna dihapus."), onError: () => toast.error("Akun gagal dihapus.") });
  const set = <K extends keyof typeof blankUser>(k: K, v: (typeof blankUser)[K]) => setForm((p) => ({ ...p, [k]: v }));
  const openForm = (r: Row | null) => { setEditing(r); const m = r ? metaOf(String(r.id)) : { userType: "LOCAL", mustChangePassword: false }; const fresh: UserForm = { ...blankUser, roles: roleList.some((x) => x.value === "RESEPSIONIS") ? ["RESEPSIONIS"] : [] }; setForm(r ? { username: r.username, fullName: r.full_name, nip: r.nip ?? "", phone: r.phone ?? "", buildingCode: r.building_code || "ALL", zoneCode: r.zone_code || "ALL", roles: ((r.user_roles ?? []) as Row[]).map((x) => String(x.role)), userType: m.userType, mustChangePassword: m.mustChangePassword, password: "", active: r.active } : fresh); setOpen(true); };
  const submit = () => { if (!form.roles.length) return toast.error("Pilih minimal satu peran."); if (!form.fullName.trim() || (!editing && (!form.username.trim() || form.password.length < 8))) return toast.error("Lengkapi nama pengguna, nama, dan kata sandi minimal 8 karakter."); if (editing) update.mutate({ data: { userId: editing.id, fullName: form.fullName, nip: form.nip || undefined, phone: form.phone || undefined, buildingCode: form.buildingCode === "ALL" ? undefined : form.buildingCode, zoneCode: form.zoneCode === "ALL" ? undefined : form.zoneCode, roles: form.roles, userType: form.userType as "LOCAL" | "AD", mustChangePassword: form.mustChangePassword, active: form.active, password: form.password || undefined } }); else create.mutate({ data: { username: form.username, fullName: form.fullName, nip: form.nip || undefined, phone: form.phone || undefined, buildingCode: form.buildingCode === "ALL" ? undefined : form.buildingCode, zoneCode: form.zoneCode === "ALL" ? undefined : form.zoneCode, roles: form.roles, userType: form.userType as "LOCAL" | "AD", mustChangePassword: form.mustChangePassword, password: form.password } }); return; };
  const requestStatus = async (r: Row, status: string) => { await db("account_requests").update({ status }).eq("id", r.id); toast.success("Status permohonan diperbarui."); void requests.refetch(); };
  return <><PageHeader title="Pengguna" description="Akun pengguna, peran, dan penempatan gedung"><Button onClick={() => openForm(null)} disabled={!me?.can("users.manage")}><Plus /> Tambah pengguna</Button></PageHeader><div className="space-y-4"><Panel><DataTable cols={[{ key: "username", header: "Nama Pengguna", render: (r) => <b>{r.username}</b> }, { key: "full_name", header: "Nama Lengkap" }, { key: "role", header: "Peran", render: (r) => <><span className="block">{(r.user_roles ?? []).map((x: Row) => roleLabel(String(x.role), roleList)).join(", ") || "-"}</span><span className="block text-xs text-muted-foreground">{USER_TYPES[metaOf(String(r.id)).userType] ?? metaOf(String(r.id)).userType}{metaOf(String(r.id)).mustChangePassword ? " · wajib ganti sandi" : ""}</span></> }, { key: "nip", header: "NIP", render: (r) => r.nip || "-" }, { key: "zone_code", header: "Zona", render: (r) => r.zone_code || "-" }, { key: "building_code", header: "Gedung", render: (r) => r.building_code || "-" }, { key: "active", header: "Status", render: (r) => <StatusBadge value={r.active ? "READY" : "CLOSED"} labels={{ READY: "Aktif", CLOSED: "Nonaktif" }} /> }, { key: "aksi", header: "Aksi", className: "text-right", render: (r) => <div className="flex flex-wrap justify-end gap-1"><Button size="sm" variant="ghost" onClick={() => openForm(r)} disabled={!me?.can("users.manage")}><Pencil /> Ubah</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleting(r)} disabled={!me?.can("users.manage") || r.id === me.id}><Trash2 /> Hapus</Button></div> }]} rows={q.data ?? []} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} /></Panel><Panel title="Permohonan Akun & Lupa Kata Sandi"><DataTable cols={[{ key: "kind", header: "Jenis", render: (r) => r.kind === "REGISTER" ? "Daftar Akun" : "Lupa Kata Sandi" }, { key: "username", header: "Nama Pengguna" }, { key: "full_name", header: "Nama" }, { key: "phone", header: "Telepon" }, { key: "note", header: "Keterangan" }, { key: "status", header: "Status" }, { key: "aksi", header: "Verifikasi", render: (r) => r.status === "PENDING" ? (me?.can("users.manage") ? <div className="flex flex-wrap gap-1"><Button size="sm" onClick={() => void requestStatus(r, "APPROVED")}><UserCheck /> Setujui</Button><Button size="sm" variant="outline" onClick={() => void requestStatus(r, "REJECTED")}><X /> Tolak</Button></div> : <span className="text-xs text-muted-foreground">Menunggu verifikasi</span>) : "Selesai" }]} rows={requests.data ?? []} loading={requests.isLoading} error={requests.isError} empty="Belum ada permohonan." /></Panel></div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{editing ? "Ubah pengguna" : "Tambah pengguna"}</DialogTitle><DialogDescription>Kata sandi hanya dikirim melalui koneksi aman dan tidak ditampilkan kembali.</DialogDescription></DialogHeader><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="Nama Pengguna" required><Input aria-label="Nama Pengguna" value={form.username} disabled={!!editing} onChange={(e) => set("username", e.target.value)} /></Field><Field label="Nama Lengkap" required><Input aria-label="Nama Lengkap" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field><Field label="NIP"><Input aria-label="NIP" value={form.nip} onChange={(e) => set("nip", e.target.value)} /></Field><Field label="No. Telepon"><Input aria-label="No. Telepon" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></Field><Field label="Penempatan Zona"><SelectBox label="Penempatan Zona" value={form.zoneCode} onChange={(v) => set("zoneCode", v)} options={zoneOpts} /></Field><Field label="Penempatan Gedung"><SelectBox label="Penempatan Gedung" value={form.buildingCode} onChange={(v) => set("buildingCode", v)} options={buildingOpts} /></Field><Field label="Tipe Pengguna"><SelectBox label="Tipe Pengguna" value={form.userType} onChange={(v) => set("userType", v)} options={Object.entries(USER_TYPES).map(([value, label]) => ({ value, label }))} /></Field>
<Field label="Peran (boleh lebih dari satu)" required className="sm:col-span-2"><div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">{roleList.map((r) => <label key={r.value} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-accent/50"><Checkbox aria-label={`Peran ${r.label}`} checked={form.roles.includes(r.value)} onCheckedChange={(v) => set("roles", v === true ? [...form.roles, r.value] : form.roles.filter((x) => x !== r.value))} /><span>{r.label}</span></label>)}</div></Field>
<label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={form.mustChangePassword} onCheckedChange={(v) => set("mustChangePassword", v === true)} /> Wajib ganti kata sandi saat masuk berikutnya</label><Field label={editing ? "Kata Sandi Baru (opsional)" : "Kata Sandi"} required={!editing} className="sm:col-span-2"><Input aria-label="Kata Sandi" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} /></Field>{editing && <label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={form.active} onCheckedChange={(v) => set("active", v === true)} /> Akun aktif</label>}</div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Batal</Button><Button onClick={submit} disabled={create.isPending || update.isPending}>Simpan</Button></DialogFooter></DialogContent></Dialog>
    <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus akun {deleting?.username}?</AlertDialogTitle><AlertDialogDescription>Akun tidak akan bisa masuk lagi. Data reservasi yang sudah dibuat tetap tersimpan.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={() => deleting && remove.mutate({ data: { userId: deleting.id } })}>Hapus akun</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}

export function PermissionsPage() {
  const { data: me } = useMe(); const { roles: roleList } = useRefLists(); const canManage = !!me?.can("rbac.manage");
  const qc = useQueryClient(); const q = useQuery({ queryKey: ["role-permissions"], queryFn: () => fetchAll(() => db("role_permissions").select("*")) }); const [pick, setPick] = useState("RESEPSIONIS");
  const role = roleList.some((r) => r.value === pick) ? pick : (roleList[0]?.value ?? "RESEPSIONIS");
  const override = (r: string, p: string) => (q.data ?? []).find((x) => x.role === r && x.perm === p)?.allowed as boolean | undefined;
  const allowed = (r: string, p: string) => override(r, p) ?? (defaultPermsOf(r).includes(p) && !(r !== "SUPER_ADMIN" && LOCKED_PERMS.includes(p)));
  const toggle = async (r: string, p: string, value: boolean) => { const { error } = await db("role_permissions").upsert({ role: r, perm: p, allowed: value }); if (error) return toast.error("Hak akses gagal disimpan."); await audit("UBAH", "Hak Akses", `${roleLabel(r, roleList)} · ${p} · ${value ? "Izinkan" : "Tolak"}`); void qc.invalidateQueries({ queryKey: ["role-permissions"] }); void qc.invalidateQueries({ queryKey: ["me"] }); return; };
  const reset = async () => { await db("role_permissions").delete().eq("role", role); toast.success("Hak akses dikembalikan ke bawaan."); void qc.invalidateQueries({ queryKey: ["role-permissions"] }); void qc.invalidateQueries({ queryKey: ["me"] }); };
  return <><PageHeader title="Matriks Hak Akses" description="Hak akses tiap divisi (RBAC)"><Button variant="outline" disabled={!canManage} onClick={() => void reset()}>Kembalikan ke bawaan</Button></PageHeader>{!canManage && <p role="note" className="mb-3 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">Anda hanya dapat melihat matriks ini. Perubahan hak akses membutuhkan izin ubah matriks.</p>}<div className="mb-4"><RolesPanel /></div><Panel><div className="mb-4 max-w-sm"><Field label="Pilih Peran"><SelectBox label="Pilih Peran" value={role} onChange={(v) => setPick(v)} options={roleList.map((r) => ({ value: r.value, label: r.label }))} /></Field></div><div className="space-y-4">{PERM_GROUPS.map((g) => <section key={g.key} className="overflow-hidden rounded-xl border"><h2 className="bg-muted px-3 py-2 text-sm font-semibold">{g.label}</h2><div className="divide-y">{g.perms.map(([perm, label]) => { const locked = role !== "SUPER_ADMIN" && LOCKED_PERMS.includes(perm); return <label key={perm} className="flex cursor-pointer items-start justify-between gap-3 px-3 py-2.5 text-sm hover:bg-accent/40 sm:items-center"><span className="min-w-0 break-words"><b>{label}</b><span className="block text-xs text-muted-foreground sm:ml-2 sm:inline">{perm}{locked && " · khusus Super Admin"}</span></span><Checkbox className="mt-0.5 shrink-0 sm:mt-0" aria-label={`${roleLabel(role, roleList)} ${perm}`} checked={allowed(role, perm)} disabled={!canManage || locked || role === "SUPER_ADMIN"} onCheckedChange={(v) => void toggle(role, perm, v === true)} /></label>; })}</div></section>)}</div><p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4" /> Peran Super Admin selalu memiliki seluruh izin. {ALL_PERMS.length} izin tersedia.</p></Panel></>;
}

export function SessionsPage() {
  const { data: me } = useMe();
  const qc = useQueryClient(); const revoke = useServerFn(adminRevokeUserSessions); const mutation = useMutation({ mutationFn: revoke, onSuccess: (r) => { if (r.ok) { toast.success("Semua sesi perangkat pengguna telah diakhiri."); void qc.invalidateQueries({ queryKey: ["sessions"] }); } else toast.error(r.error); } });
  const [revoking, setRevoking] = useState<Row | null>(null);
  const q = useQuery({ queryKey: ["sessions"], queryFn: () => fetchAll(() => db("user_sessions").select("*").order("last_seen", { ascending: false })) });
  return <><PageHeader title="Sesi Aktif" description="Perangkat yang sedang login" /><Panel><DataTable cols={[{ key: "username", header: "Nama Pengguna" }, { key: "device", header: "Perangkat", render: (r) => <span className="block max-w-[240px] truncate sm:max-w-lg" title={r.device}>{r.device}</span> }, { key: "started_at", header: "Mulai", render: (r) => fmtDateTime(r.started_at) }, { key: "last_seen", header: "Terakhir Aktif", render: (r) => fmtDateTime(r.last_seen) }, { key: "aksi", header: "Aksi", render: (r) => <Button size="sm" variant="outline" disabled={!me?.can("sessions.manage")} onClick={() => setRevoking(r)}><MonitorOff /> Keluarkan semua perangkat</Button> }]} rows={q.data ?? []} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} /></Panel><AlertDialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Keluarkan {revoking?.username} dari semua perangkat?</AlertDialogTitle><AlertDialogDescription>Semua sesi aktif pengguna ini akan diakhiri dan pengguna harus masuk kembali.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={() => { if (revoking) { mutation.mutate({ data: { userId: revoking.user_id } }); setRevoking(null); } }}>Keluarkan</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}

const AUDIT_LABEL: Record<string, string> = {
  LOGIN: "Masuk", LOGOUT: "Keluar", TAMBAH: "Tambah", UBAH: "Ubah", HAPUS: "Hapus", BAYAR: "Pembayaran", VOID: "Void kwitansi",
  CHECKIN: "Check-in", CHECKOUT: "Check-out", PINDAH: "Pindah kamar", EXTEND: "Extend", "MINTA CEK": "Minta cek unit",
  CLEARANCE: "Periksa check-out", QC: "QC", BERSIH: "Bersih", "PEMBERSIHAN HARIAN": "Pembersihan harian",
};
export function AuditPage() {
  const today = todayWIB();
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const [action, setAction] = useState("ALL");
  const [entity, setEntity] = useState("ALL");
  const q = useQuery({ queryKey: ["audit"], queryFn: () => fetchAll(() => db("audit_logs").select("*").order("created_at", { ascending: false })) });
  const all = q.data ?? [];
  const actions = [...new Set(all.map((r: Row) => String(r.action ?? "")))].filter(Boolean).sort();
  const entities = [...new Set(all.map((r: Row) => String(r.entity ?? "")))].filter(Boolean).sort();
  const rows = all.filter((r: Row) => {
    const d = isoDateWIB(r.created_at);
    if (from && d < from) return false;
    if (to && d > to) return false;
    if (action !== "ALL" && r.action !== action) return false;
    if (entity !== "ALL" && r.entity !== entity) return false;
    return !search || `${r.actor_name} ${r.action} ${r.entity} ${r.detail}`.toLowerCase().includes(search.toLowerCase());
  });
  const quick = (days: number) => { setFrom(addDays(today, -(days - 1))); setTo(today); };
  const reset = () => { setSearch(""); setFrom(addDays(today, -29)); setTo(today); setAction("ALL"); setEntity("ALL"); };
  return <><PageHeader title="Jejak Audit" description="Riwayat perubahan data, void kwitansi, dan hapus data"><Button variant="outline" onClick={() => { reset(); void q.refetch(); }}>Reset filter</Button></PageHeader><Panel>
    <div className="mb-3 flex flex-wrap items-end gap-2">
      <Field label="Cari" className="min-w-[220px] flex-1"><Input aria-label="Cari audit" placeholder="Cari petugas, tindakan, atau data…" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
      <Field label="Dari tanggal"><Input aria-label="Dari tanggal audit" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
      <Field label="Sampai tanggal"><Input aria-label="Sampai tanggal audit" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
      <Field label="Tindakan"><SelectBox label="Tindakan" className="w-44" value={action} onChange={setAction} options={[{ value: "ALL", label: "Semua tindakan" }, ...actions.map((a) => ({ value: a, label: AUDIT_LABEL[a] ?? a }))]} /></Field>
      <Field label="Modul"><SelectBox label="Modul" className="w-44" value={entity} onChange={setEntity} options={[{ value: "ALL", label: "Semua modul" }, ...entities.map((m) => ({ value: m, label: m }))]} /></Field>
    </div>
    <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="mr-1 text-muted-foreground">Cepat:</span>
      <Button size="sm" variant="outline" onClick={() => quick(1)}>Hari ini</Button>
      <Button size="sm" variant="outline" onClick={() => quick(7)}>7 hari</Button>
      <Button size="sm" variant="outline" onClick={() => quick(30)}>30 hari</Button>
      <Button size="sm" variant="outline" onClick={() => void q.refetch()}>Muat ulang</Button>
      <span className="ml-auto tabular text-muted-foreground">{rows.length.toLocaleString("id-ID")} catatan</span>
    </div>
    <DataTable cols={[{ key: "created_at", header: "Waktu", render: (r) => fmtDateTime(r.created_at) }, { key: "actor_name", header: "Petugas" }, { key: "action", header: "Tindakan", render: (r) => <StatusBadge value={r.action === "HAPUS" ? "BATAL" : r.action === "TAMBAH" ? "READY" : "BOOKING"} labels={{ BATAL: AUDIT_LABEL[r.action] ?? r.action, READY: AUDIT_LABEL[r.action] ?? r.action, BOOKING: AUDIT_LABEL[r.action] ?? r.action }} /> }, { key: "entity", header: "Modul" }, { key: "detail", header: "Rincian" }]} rows={rows} loading={q.isLoading} error={q.isError} onReload={() => void q.refetch()} empty="Tidak ada catatan audit pada filter ini." /></Panel></>;
}

const settingGroups: { title: string; fields: [string, string][] }[] = [{ title: "Identitas Aplikasi", fields: [["app.name", "Nama Aplikasi (singkat)"], ["app.title", "Judul Tab Browser"], ["app.subtitle", "Subjudul Aplikasi"], ["app.ministry", "Nama Kementerian"], ["app.footer", "Teks Footer"]] }, { title: "Identitas Instansi", fields: [["org.name", "Nama Instansi"], ["org.ministry", "Kementerian"], ["org.address", "Alamat"], ["org.helpdesk", "Pusat Bantuan"], ["org.hours", "Jam Layanan"]] }, { title: "Rekening", fields: [["bank.name", "Nama Bank"], ["bank.account", "Nomor Rekening"], ["bank.holder", "Atas Nama"]] }, { title: "Kebijakan", fields: [["policy.checkin", "Jam Check-in"], ["policy.checkout", "Jam Check-out"], ["policy.session_hours", "Batas Sesi (jam)"]] }];
export function SettingsPage() {
  const { data: me } = useMe(); const canSave = !!me?.can("settings.manage");
  const qc = useQueryClient(); const q = useQuery({ queryKey: ["settings"], queryFn: () => fetchAll(() => db("app_settings").select("*")) }); const [values, setValues] = useState<Record<string, string> | null>(null); const current = values ?? Object.fromEntries((q.data ?? []).map((r) => [r.key, r.value]));
  const save = async () => { const allowedKeys = settingGroups.flatMap((g) => g.fields.map(([key]) => key)); const payload = allowedKeys.map((key) => ({ key, value: current[key] ?? IDENTITY_SETTING_DEFAULTS[key] ?? "" })); const { error } = await db("app_settings").upsert(payload); if (error) return toast.error("Pengaturan gagal disimpan."); await audit("UBAH", "Pengaturan Sistem"); toast.success("Pengaturan sistem tersimpan."); setValues(null); void qc.invalidateQueries({ queryKey: ["settings"] }); void qc.invalidateQueries({ queryKey: ["app-identity"] }); return; };
  return <><PageHeader title="Pengaturan Sistem" description="Identitas aplikasi, identitas instansi, rekening, dan kebijakan"><Button onClick={() => void save()} disabled={q.isLoading || !canSave}><Save /> Simpan perubahan</Button></PageHeader><div className="grid grid-cols-1 gap-4 lg:grid-cols-3">{settingGroups.map((g) => <Panel key={g.title} title={g.title}><div className="space-y-3">{g.fields.map(([key, label]) => <Field key={key} label={label}><Input aria-label={label} value={current[key] ?? IDENTITY_SETTING_DEFAULTS[key] ?? ""} disabled={!canSave} onChange={(e) => setValues({ ...current, [key]: e.target.value })} /></Field>)}</div></Panel>)}</div></>;
}

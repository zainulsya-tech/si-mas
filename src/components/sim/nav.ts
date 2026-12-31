import {
  BarChart3,
  BedDouble,
  BookOpen,
  Boxes,
  CalendarPlus,
  ClipboardCheck,
  ClipboardList,
  Database,
  DoorOpen,
  History,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  MonitorSmartphone,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { FileRouteTypes } from "@/routeTree.gen";

export type To = FileRouteTypes["to"];
export type NavLeaf = { to: To; label: string; icon: LucideIcon; hint?: string; perm?: string; anyPerm?: string[] };
export type NavItem = { label: string; icon: LucideIcon; to?: To; perm?: string; anyPerm?: string[]; items?: NavLeaf[] };

export const NAV: NavItem[] = [
  { label: "Dasbor", icon: LayoutDashboard, to: "/dasbor", perm: "dashboard.view" },
  {
    label: "Reservasi",
    icon: BedDouble,
    items: [
      { to: "/reservasi/baru", label: "Buat Reservasi", icon: CalendarPlus, perm: "reservation.create", hint: "Form reservasi: data pemesan di kiri, fasilitas per tab di kanan" },
      { to: "/reservasi", label: "Daftar Reservasi", icon: ClipboardList, perm: "reservation.view", hint: "Semua reservasi, check-in, pelunasan, dan check-out" },
      { to: "/ketersediaan", label: "Denah & Ketersediaan", icon: LayoutGrid, anyPerm: ["reservation.view", "hk.view"], hint: "Status kamar per gedung, lantai, dan kalender" },
    ],
  },
  { label: "Master Data", icon: Database, to: "/master", perm: "master.view" },
  { label: "Keuangan", icon: Wallet, to: "/keuangan", anyPerm: ["payment.create", "payment.export", "ledger.view"] },
  { label: "Laporan", icon: BarChart3, to: "/laporan", anyPerm: ["report.finance", "report.ops", "ledger.view", "report.export", "reservation.export"] },
  {
    label: "Pemeliharaan",
    icon: Wrench,
    items: [
      { to: "/operasional/pemeliharaan", label: "Daftar Pemeliharaan", icon: Wrench, perm: "maint.view", hint: "Laporan kerusakan RINGAN/BERAT, penugasan teknisi, dan status perbaikan" },
      { to: "/operasional/kebersihan", label: "Kebersihan", icon: Sparkles, perm: "hk.view", hint: "Pembersihan harian, prioritas check-out, pasca teknisi, dan area umum per gedung dan lantai" },
      { to: "/operasional/qc", label: "Kendali Mutu (QC)", icon: ClipboardCheck, perm: "qc.inspect", hint: "Periksa hasil kebersihan dan perbaikan" },
      { to: "/operasional/clearance", label: "Pemeriksaan Check-out", icon: DoorOpen, anyPerm: ["clearance.inspect", "clearance.fine"], hint: "Pemeriksaan kamar saat tamu check-out" },
    ],
  },
  { label: "Inventaris", icon: Boxes, to: "/inventaris", perm: "inventory.view" },
  {
    label: "Administrasi",
    icon: ShieldCheck,
    items: [
      { to: "/admin/pengguna", label: "Pengguna", icon: Users, perm: "users.view", hint: "Akun pengguna, peran, dan penempatan gedung" },
      { to: "/admin/hak-akses", label: "Matriks Hak Akses", icon: KeyRound, anyPerm: ["rbac.manage", "users.view"], hint: "Hak akses tiap divisi (RBAC)" },
      { to: "/admin/sesi", label: "Sesi Aktif", icon: MonitorSmartphone, perm: "sessions.manage", hint: "Perangkat yang sedang login" },
      { to: "/admin/audit", label: "Jejak Audit", icon: History, perm: "audit.view", hint: "Jejak semua perubahan data" },
      { to: "/admin/pengaturan", label: "Pengaturan Sistem", icon: Settings, perm: "settings.manage", hint: "Identitas instansi, rekening, dan kebijakan" },
    ],
  },
  { label: "Bantuan", icon: LifeBuoy, to: "/bantuan" },
];

export const NAV_MATCH: Record<string, string[]> = { "/laporan": ["/laporan", "/zona"], "/operasional/pemeliharaan": ["/operasional"] };

export const CRUMBS: [string, string][] = [
  ["/dasbor", "Dasbor"],
  ["/reservasi/baru", "Reservasi › Buat Reservasi"],
  ["/reservasi", "Reservasi › Daftar Reservasi"],
  ["/ketersediaan", "Reservasi › Denah & Ketersediaan"],
  ["/master", "Master Data"],
  ["/laporan", "Laporan"],
  ["/laporan/keuangan", "Laporan › Keuangan"],
  ["/laporan/operasional", "Laporan › Operasional"],
  ["/laporan/berita-acara", "Laporan › Berita Acara Harian"],
  ["/keuangan", "Keuangan"],
  ["/keuangan/buku-besar", "Laporan › Buku Besar"],
  ["/zona", "Laporan › Ringkasan Zona"],
  ["/operasional/harian", "Pemeliharaan › Kebersihan"],
  ["/operasional/pemeliharaan", "Pemeliharaan › Daftar Pemeliharaan"],
  ["/operasional/kebersihan", "Pemeliharaan › Kebersihan"],
  ["/operasional/qc", "Pemeliharaan › Kendali Mutu (QC)"],
  ["/operasional/clearance", "Pemeliharaan › Pemeriksaan Check-out"],
  ["/chat", "Chat Operasional"],
  ["/inventaris", "Inventaris"],
  ["/admin/pengguna", "Administrasi › Pengguna"],
  ["/admin/hak-akses", "Administrasi › Matriks Hak Akses"],
  ["/admin/sesi", "Administrasi › Sesi Aktif"],
  ["/admin/audit", "Administrasi › Jejak Audit"],
  ["/admin/pengaturan", "Administrasi › Pengaturan Sistem"],
  ["/bantuan", "Bantuan"],
  ["/profil", "Profil & Keamanan"],
];

/** Apakah alamat rute termasuk menu tersebut, termasuk rute alias. */
export function isPathActive(to: string, path: string): boolean {
  return path === to || path.startsWith(to + "/") || (NAV_MATCH[to] ?? []).some((m) => path === m || path.startsWith(m + "/"));
}
/** Menu aktif dihitung dari alamat rute, termasuk rute alias. */
export function isNavActive(n: NavItem, path: string): boolean {
  return n.to ? isPathActive(n.to, path) : (n.items ?? []).some((i) => isPathActive(i.to, path));
}
export const HELP_ICON = BookOpen;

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
      { to: "/reservasi/buat", label: "Buat Reservasi", icon: CalendarPlus, perm: "reservation.create", hint: "Form reservasi: data pemesan di kiri, fasilitas per tab di kanan" },
      { to: "/reservasi/daftar", label: "Daftar Reservasi", icon: ClipboardList, perm: "reservation.view", hint: "Semua reservasi, check-in, pelunasan, dan check-out" },
      { to: "/reservasi/denah", label: "Denah & Ketersediaan", icon: LayoutGrid, perm: "reservation.view", hint: "Status kamar per gedung, lantai, dan kalender" },
    ],
  },
  { label: "Master Data", icon: Database, to: "/master", perm: "master.view" },
  { label: "Laporan", icon: BarChart3, to: "/laporan", anyPerm: ["report.finance", "report.ops", "ledger.view", "report.export", "reservation.export"] },
  {
    label: "Pemeliharaan",
    icon: Wrench,
    items: [
      { to: "/pemeliharaan/daftar", label: "Daftar Pemeliharaan", icon: Wrench, perm: "maint.view", hint: "Laporan kerusakan RINGAN/BERAT, penugasan teknisi, dan status perbaikan" },
      { to: "/pemeliharaan/kebersihan", label: "Kebersihan Kamar", icon: Sparkles, perm: "hk.view", hint: "Antrean pembersihan, checklist, dan foto bukti" },
      { to: "/pemeliharaan/qc", label: "Quality Control", icon: ClipboardCheck, perm: "qc.inspect", hint: "Periksa hasil kebersihan dan perbaikan" },
      { to: "/pemeliharaan/clearance", label: "Clearance Check-out", icon: DoorOpen, anyPerm: ["clearance.inspect", "clearance.fine"], hint: "Pemeriksaan kamar saat tamu check-out" },
    ],
  },
  { label: "Inventaris", icon: Boxes, to: "/inventaris", perm: "inventory.view" },
  {
    label: "Administrasi",
    icon: ShieldCheck,
    items: [
      { to: "/admin/pengguna", label: "Pengguna", icon: Users, perm: "users.view", hint: "Akun pengguna, peran, dan penempatan gedung" },
      { to: "/admin/hak-akses", label: "Matriks Hak Akses", icon: KeyRound, perm: "rbac.manage", hint: "Hak akses tiap divisi (RBAC)" },
      { to: "/admin/sesi", label: "Sesi Aktif", icon: MonitorSmartphone, perm: "sessions.manage", hint: "Perangkat yang sedang login" },
      { to: "/admin/audit", label: "Audit Trail", icon: History, perm: "audit.view", hint: "Jejak semua perubahan data" },
      { to: "/admin/pengaturan", label: "Pengaturan Sistem", icon: Settings, perm: "settings.manage", hint: "Identitas instansi, rekening, dan kebijakan" },
    ],
  },
  { label: "Bantuan", icon: LifeBuoy, to: "/bantuan" },
];

export const CRUMBS: [string, string][] = [
  ["/dasbor", "Dasbor"],
  ["/reservasi/buat", "Reservasi › Buat Reservasi"],
  ["/reservasi/daftar", "Reservasi › Daftar Reservasi"],
  ["/reservasi/denah", "Reservasi › Denah & Ketersediaan"],
  ["/master", "Master Data"],
  ["/laporan", "Laporan"],
  ["/pemeliharaan/daftar", "Pemeliharaan › Daftar Pemeliharaan"],
  ["/pemeliharaan/kebersihan", "Pemeliharaan › Kebersihan Kamar"],
  ["/pemeliharaan/qc", "Pemeliharaan › Quality Control"],
  ["/pemeliharaan/clearance", "Pemeliharaan › Clearance Check-out"],
  ["/inventaris", "Inventaris"],
  ["/admin/pengguna", "Administrasi › Pengguna"],
  ["/admin/hak-akses", "Administrasi › Matriks Hak Akses"],
  ["/admin/sesi", "Administrasi › Sesi Aktif"],
  ["/admin/audit", "Administrasi › Audit Trail"],
  ["/admin/pengaturan", "Administrasi › Pengaturan Sistem"],
  ["/bantuan", "Bantuan"],
  ["/profil", "Profil & Keamanan"],
];
export const HELP_ICON = BookOpen;

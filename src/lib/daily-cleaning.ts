export const DAILY_TYPES: Record<string, string> = { TERISI: "Kamar terisi", KOSONG: "Kamar kosong", FASILITAS: "Aula / fasilitas", AREA: "Area umum" };
export const DAILY_STATUS: Record<string, string> = { BELUM: "Belum", SELESAI: "Selesai", DILEWATI: "Dilewati" };
export const DAILY_REASONS: Record<string, string> = { DND: "Tamu minta tidak diganggu (DND)", TOLAK: "Tamu menolak dibersihkan", AKSES: "Tidak bisa diakses / terkunci", RUSAK: "Unit rusak — dilaporkan ke pemeliharaan", LAINNYA: "Lainnya" };
export const DAILY_CHECKLIST: Record<string, string[]> = {
  TERISI: ["Rapikan tempat tidur", "Buang sampah & ganti kantong", "Bersihkan kamar mandi & toilet", "Sapu & pel lantai", "Isi ulang air minum / amenities"],
  KOSONG: ["Bersihkan debu perabot", "Sapu & pel lantai", "Siram & cek kamar mandi", "Cek AC, lampu & jendela"],
  FASILITAS: ["Kebersihan lantai & panggung", "Kosongkan tempat sampah", "Rapikan kursi & meja", "Bersihkan toilet fasilitas"],
  AREA: ["Sapu & pel lantai", "Kosongkan tempat sampah", "Lap kaca, pegangan & wastafel", "Cek penerangan & bau"],
};
export function canBulkClean(task: { task_type: string; status: string; task_date: string }, today: string): boolean {
  return task.task_date === today && task.status === "BELUM" && task.task_type !== "TERISI";
}
export function completeDailyChecklist(kind: string, checks: Record<string, boolean>): boolean {
  const steps = DAILY_CHECKLIST[kind];
  return !!steps?.length && steps.every((step) => checks[step] === true);
}

export const DAILY_TYPES: Record<string, string> = { TERISI: "Kamar terisi", KOSONG: "Kamar kosong", FASILITAS: "Aula / fasilitas", AREA: "Area umum" };
export const DAILY_STATUS: Record<string, string> = { BELUM: "Belum", SELESAI: "Selesai", DILEWATI: "Dilewati" };
export const DAILY_REASONS: Record<string, string> = { DND: "Tamu minta tidak diganggu (DND)", TOLAK: "Tamu menolak dibersihkan", AKSES: "Tidak bisa diakses / terkunci", RUSAK: "Unit rusak — dilaporkan ke pemeliharaan", LAINNYA: "Lainnya" };

export const CHECKLIST_KINDS = ["ROOM", "FASILITAS", "AREA"] as const;
export type ChecklistKind = (typeof CHECKLIST_KINDS)[number];
export type ChecklistLists = Record<ChecklistKind, string[]>;

export const CHECKLIST_LABELS: Record<ChecklistKind, string> = {
  ROOM: "Kamar (harian & prioritas)",
  FASILITAS: "Aula / fasilitas",
  AREA: "Area umum",
};

/** Default checklist used when Master Data has no saved list yet. */
export const DEFAULT_CHECKLISTS: ChecklistLists = {
  ROOM: [
    "Tempat tidur & linen bersih",
    "Kamar mandi bersih dan berfungsi",
    "Lantai, meja, dan lemari bersih",
    "AC, lampu, dan stopkontak diperiksa",
    "Amenities dan perlengkapan dilengkapi",
    "Sampah dikosongkan",
  ],
  FASILITAS: ["Kebersihan lantai & panggung", "Kosongkan tempat sampah", "Rapikan kursi & meja", "Bersihkan toilet fasilitas"],
  AREA: ["Sapu & pel lantai", "Kosongkan tempat sampah", "Lap kaca, pegangan & wastafel", "Cek penerangan & bau"],
};

/** Daily task types use the same lists as Master Data; room tasks (TERISI/KOSONG) share one room list. */
export const DAILY_CHECKLIST: Record<string, string[]> = {
  TERISI: DEFAULT_CHECKLISTS.ROOM,
  KOSONG: DEFAULT_CHECKLISTS.ROOM,
  FASILITAS: DEFAULT_CHECKLISTS.FASILITAS,
  AREA: DEFAULT_CHECKLISTS.AREA,
};

/** Fill missing or empty lists with defaults and limit each list to 30 steps. */
export function normalizeChecklists(input: unknown): ChecklistLists {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out = {} as ChecklistLists;
  for (const kind of CHECKLIST_KINDS) {
    const raw = src[kind];
    const list = Array.isArray(raw)
      ? Array.from(new Set(raw.map((s) => String(s).trim()).filter(Boolean))).slice(0, 30)
      : [];
    out[kind] = list.length ? list : [...DEFAULT_CHECKLISTS[kind]];
  }
  return out;
}

/** Room daily tasks (TERISI, KOSONG) and priority rooms all use the ROOM list. */
export function checklistKindFor(taskType: string): ChecklistKind {
  if (taskType === "FASILITAS") return "FASILITAS";
  if (taskType === "AREA") return "AREA";
  return "ROOM";
}

export const CHECKLIST_NOTES_KEY = "__catatan";

export type ChecklistMarks = { checks: Record<string, boolean>; notes: Record<string, string> };

/** Read a stored checklist jsonb: step -> true/false, plus notes for steps that were not checked. */
export function readChecklist(raw: unknown): ChecklistMarks {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const checks: Record<string, boolean> = {};
  const notes: Record<string, string> = {};
  for (const [k, v] of Object.entries(src)) {
    if (k === CHECKLIST_NOTES_KEY) {
      if (v && typeof v === "object") {
        for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) notes[sk] = String(sv ?? "");
      }
      continue;
    }
    if (typeof v === "boolean") checks[k] = v;
  }
  return { checks, notes };
}

/** Build the jsonb stored on the task. Notes are kept only for steps that are not checked. */
export function writeChecklist(checks: Record<string, boolean>, notes: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const cleanNotes: Record<string, string> = {};
  for (const [k, v] of Object.entries(checks)) out[k] = v === true;
  for (const [k, v] of Object.entries(notes)) {
    const t = String(v ?? "").trim();
    if (checks[k] !== true && t) cleanNotes[k] = t;
  }
  if (Object.keys(cleanNotes).length) out[CHECKLIST_NOTES_KEY] = cleanNotes;
  return out;
}

export function isStepDone(step: string, marks: ChecklistMarks): boolean {
  return marks.checks[step] === true || !!marks.notes[step]?.trim();
}

/** Every step must be checked, or have a note (for example "barang hilang"). */
export function checklistComplete(steps: string[], marks: ChecklistMarks): boolean {
  return steps.length > 0 && steps.every((s) => isStepDone(s, marks));
}

export function checklistSummary(steps: string[], marks: ChecklistMarks): string {
  return steps
    .map((s) => (marks.checks[s] === true ? `✓ ${s}` : `✗ ${s}${marks.notes[s]?.trim() ? ` — ${marks.notes[s].trim()}` : ""}`))
    .join("\n");
}

export function canBulkClean(task: { task_type: string; status: string; task_date: string }, today: string): boolean {
  return task.task_date === today && task.status === "BELUM" && task.task_type !== "TERISI";
}
export function completeDailyChecklist(kind: string, checks: Record<string, boolean>, lists: Record<string, string[]> = DAILY_CHECKLIST): boolean {
  const steps = lists[kind];
  return !!steps?.length && steps.every((step) => checks[step] === true);
}

import { useQuery } from "@tanstack/react-query";
import { db, type Row } from "@/lib/db";
import { todayWIB } from "@/lib/sim";
import { useMe } from "./use-me";

export type TaskCounts = {
  arrivals: number;
  departures: number;
  dirty: number;
  waitQc: number;
  maint: number;
  maintQc: number;
  clr: number;
  req: number;
};

/** Satu sumber hitungan tugas untuk Notifikasi dan kartu Tugas Hari Ini di Dasbor. */
export function useTaskCounts() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ["task-counts"],
    enabled: !!me,
    refetchInterval: 60_000,
    queryFn: async (): Promise<TaskCounts> => {
      const today = todayWIB();
      const head = { count: "exact", head: true } as const;
      const [arrive, depart, dirty, waitQc, maint, maintQc, clr, req] = await Promise.all([
        db("reservation_items").select("reservation_id, reservations!inner(status)").eq("start_date", today).eq("reservations.status", "BOOKING"),
        db("reservation_items").select("reservation_id, reservations!inner(status)").eq("end_date", today).eq("reservations.status", "CHECKIN"),
        db("rooms").select("*", head).eq("status", "DIRTY"),
        db("rooms").select("*", head).eq("status", "WAITING_QC"),
        db("maintenance_tickets").select("*", head).in("status", ["PENDING", "IN_PROGRESS"]),
        db("maintenance_tickets").select("*", head).eq("status", "MENUNGGU_QC"),
        db("clearances").select("*", head).eq("status", "MENUNGGU_CEK"),
        me?.isAdmin ? db("account_requests").select("*", head).eq("status", "PENDING") : Promise.resolve({ count: 0 }),
      ]);
      const ids = (data: unknown) => new Set(((data ?? []) as Row[]).map((r) => String(r["reservation_id"]))).size;
      return {
        arrivals: ids(arrive.data),
        departures: ids(depart.data),
        dirty: dirty.count ?? 0,
        waitQc: waitQc.count ?? 0,
        maint: maint.count ?? 0,
        maintQc: maintQc.count ?? 0,
        clr: clr.count ?? 0,
        req: req.count ?? 0,
      };
    },
  });
}

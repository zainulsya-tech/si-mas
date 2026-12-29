import { useQuery } from "@tanstack/react-query";
import { db, fetchAll, type Row } from "@/lib/db";
import { addDays, todayWIB } from "@/lib/sim";

/** Rooms, facilities and every active booking line from yesterday onwards. */
export function useBoard() {
  const today = todayWIB();
  const rooms = useQuery({
    queryKey: ["rooms", "board"],
    queryFn: () => fetchAll(() => db("rooms").select("*, buildings(code,name)").order("code")),
  });
  const facilities = useQuery({
    queryKey: ["facilities", "board"],
    queryFn: () => fetchAll(() => db("facilities").select("*, buildings(code,name)").order("code")),
  });
  const items = useQuery({
    queryKey: ["reservation_items", "active", today],
    queryFn: () =>
      fetchAll(() =>
        db("reservation_items")
          .select("*, reservations!inner(id,code,guest_name,status,pax_count)")
          .in("reservations.status", ["BOOKING", "CHECKIN"])
          .gte("end_date", addDays(today, -1))
          .order("start_date")
          .order("id"),
      ),
  });
  return {
    today,
    rooms: (rooms.data ?? []) as Row[],
    facilities: (facilities.data ?? []) as Row[],
    items: (items.data ?? []) as Row[],
    loading: rooms.isLoading || facilities.isLoading || items.isLoading,
    error: rooms.isError || facilities.isError || items.isError,
    reload: () => {
      void rooms.refetch();
      void facilities.refetch();
      void items.refetch();
    },
  };
}

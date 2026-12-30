import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { periodPriceGet, refGet } from "@/lib/extras.functions";
import { DEFAULT_ROLE_LIST, ID_TYPES, PAY_METHOD } from "@/lib/sim";
import { DEFAULT_CHECKLISTS } from "@/lib/daily-cleaning";
import type { FacilityRates } from "@/lib/facility-rates";

export type RefItem = { value: string; label: string };
export type PeriodPrice = {
  id: string;
  service_code: string;
  service_name: string;
  start_date: string;
  end_date: string;
  price: number;
};

const defaultPay: RefItem[] = Object.entries(PAY_METHOD).map(([value, label]) => ({ value, label }));
const defaultId: RefItem[] = ID_TYPES.map((x) => ({ value: x, label: x }));

/** Master payment methods and ID types, with built-in defaults when nothing is saved yet. */
export function useRefLists() {
  const fn = useServerFn(refGet);
  const q = useQuery({ queryKey: ["ref-lists"], queryFn: () => fn(), staleTime: 0 });
  return {
    pay_methods: q.data?.pay_methods?.length ? q.data.pay_methods : defaultPay,
    id_types: q.data?.id_types?.length ? q.data.id_types : defaultId,
    checklists: q.data?.checklists ?? DEFAULT_CHECKLISTS,
    facility_rates: (q.data?.facility_rates ?? {}) as FacilityRates,
    roles: q.data?.roles?.length ? q.data.roles : DEFAULT_ROLE_LIST,
    revs: q.data?.revs ?? { pay_methods: "0", id_types: "0", checklists: "0", facility_rates: "0", roles: "0" },
    loading: q.isLoading,
  };
}

/** Service price per period overrides. */
export function usePeriodPrices() {
  const fn = useServerFn(periodPriceGet);
  const q = useQuery({ queryKey: ["period-prices"], queryFn: () => fn(), staleTime: 60_000 });
  const rows = (q.data?.rows ?? []) as PeriodPrice[];
  const priceFor = (code: string, base: number, date: string) => {
    const hit = rows.find((x) => x.service_code === code && (!x.start_date || date >= x.start_date) && (!x.end_date || date <= x.end_date));
    return hit ? Number(hit.price) : base;
  };
  return { rows, priceFor };
}

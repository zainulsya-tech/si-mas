import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { settingsGet } from "@/lib/extras.functions";
import { PUBLIC_SETTING_DEFAULTS } from "@/lib/app-identity";

/** Pengaturan instansi, rekening, dan kebijakan dari Pengaturan Sistem; memakai bawaan bila belum diatur. */
export function useAppSettings(): Record<string, string> {
  const fn = useServerFn(settingsGet);
  const q = useQuery({ queryKey: ["app-settings"], queryFn: () => fn(), staleTime: 60_000 });
  const merged: Record<string, string> = { ...PUBLIC_SETTING_DEFAULTS };
  for (const [k, v] of Object.entries(q.data ?? {})) {
    if (typeof v === "string" && v.trim() !== "") merged[k] = v;
  }
  return merged;
}

import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { identityGet } from "@/lib/extras.functions";
import { DEFAULT_IDENTITY, type AppIdentity } from "@/lib/app-identity";

/** Identitas aplikasi dari Pengaturan Sistem; memakai bawaan bila belum diatur. */
export function useAppIdentity(): AppIdentity {
  const fn = useServerFn(identityGet);
  const q = useQuery({ queryKey: ["app-identity"], queryFn: () => fn(), staleTime: 30_000 });
  return q.data ?? DEFAULT_IDENTITY;
}

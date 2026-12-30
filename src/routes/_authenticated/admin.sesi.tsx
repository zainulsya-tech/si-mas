import { createFileRoute } from "@tanstack/react-router";
import { SessionsPage } from "@/components/sim/administration";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/admin/sesi")({ head: () => pageHead("Sesi Aktif", "Sesi Aktif — SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)."), component: SessionsPage });

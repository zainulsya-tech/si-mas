import { createFileRoute } from "@tanstack/react-router";
import { MaintenancePage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/operasional/pemeliharaan")({ head: () => pageHead("Daftar Pemeliharaan", "Laporan kerusakan, penugasan teknisi, dan status perbaikan."), component: MaintenancePage });

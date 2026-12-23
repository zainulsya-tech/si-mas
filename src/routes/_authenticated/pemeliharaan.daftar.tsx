import { createFileRoute } from "@tanstack/react-router";
import { MaintenancePage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/pemeliharaan/daftar")({ head: () => pageHead("Daftar Pemeliharaan", "Laporan kerusakan dan penugasan teknisi."), component: MaintenancePage });

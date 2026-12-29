import { createFileRoute } from "@tanstack/react-router";
import { ClearancePage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/operasional/clearance")({ head: () => pageHead("Pemeriksaan Check-out", "Pemeriksaan kamar saat tamu check-out."), component: ClearancePage });

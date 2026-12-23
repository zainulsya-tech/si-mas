import { createFileRoute } from "@tanstack/react-router";
import { ClearancePage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/pemeliharaan/clearance")({ head: () => pageHead("Clearance Check-out", "Pemeriksaan kamar dan denda saat check-out."), component: ClearancePage });

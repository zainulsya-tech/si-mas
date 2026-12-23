import { createFileRoute } from "@tanstack/react-router";
import { AvailabilityBoard } from "@/components/sim/reservations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/reservasi/denah")({ head: () => pageHead("Denah & Ketersediaan", "Status ketersediaan kamar per gedung dan tanggal."), component: AvailabilityBoard });

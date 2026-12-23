import { createFileRoute } from "@tanstack/react-router";
import { ReservationList } from "@/components/sim/reservations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/reservasi/daftar")({ head: () => pageHead("Daftar Reservasi", "Daftar reservasi, pembayaran, check-in, dan check-out."), component: ReservationList });

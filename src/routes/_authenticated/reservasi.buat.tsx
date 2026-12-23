import { createFileRoute } from "@tanstack/react-router";
import { ReservationForm } from "@/components/sim/reservations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/reservasi/buat")({ head: () => pageHead("Buat Reservasi", "Buat reservasi kamar dan fasilitas Asrama Haji Jakarta."), component: ReservationForm });

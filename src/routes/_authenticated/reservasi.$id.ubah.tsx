import { createFileRoute } from "@tanstack/react-router";
import { ReservationForm } from "@/components/sim/reservations";
import { pageHead } from "@/lib/sim";

function EditReservation() {
  const { id } = Route.useParams();
  return <ReservationForm reservationId={id} />;
}

export const Route = createFileRoute("/_authenticated/reservasi/$id/ubah")({
  head: () => pageHead("Ubah Reservasi", "Ubah data reservasi kamar dan fasilitas yang sudah tersimpan."),
  component: EditReservation,
});

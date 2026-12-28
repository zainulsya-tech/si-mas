import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/reservasi/buat")({ beforeLoad: () => { throw redirect({ to: "/reservasi/baru" }); } });

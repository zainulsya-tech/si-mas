import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/reservasi/daftar")({ beforeLoad: () => { throw redirect({ to: "/reservasi" }); } });

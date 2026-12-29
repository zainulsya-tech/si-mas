import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/reservasi/denah")({ beforeLoad: () => { throw redirect({ to: "/ketersediaan" }); } });

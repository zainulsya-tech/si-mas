import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/pemeliharaan/qc")({ beforeLoad: () => { throw redirect({ to: "/operasional/qc" }); } });

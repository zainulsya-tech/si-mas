import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/operasional/harian")({
  beforeLoad: () => {
    throw redirect({ to: "/operasional/kebersihan" });
  },
});

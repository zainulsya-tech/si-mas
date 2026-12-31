<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Enforce operational permissions in Lovable Cloud RLS through `has_permission`; keep its defaults aligned with `DEFAULT_PERMS` so hidden controls cannot bypass division permissions.
- Admin user mutations use authenticated server functions and server-only helpers; profile self-edits must not change account identity, activation, or building placement.
- Reservation money (`paid`, `subtotal`, `total`, line `price`/`nights`/`total`) and author display names are set by database triggers; app code sends them only as hints and never relies on its own values, so a crafted request cannot change a bill.
- Edits that lower a bill (larger discount, fewer manasik participants) require `checkout.override`, checked in both the database trigger and `reservationUpdate`, because the server path writes with the service role.
- Row timestamps (`created_at`) on staff-written logs are pinned by the `pin_created_at` trigger; never trust a client-sent time for ordering or history.
- Per-person (manasik) lines are always priced as master tariff × the reservation's current `pax_count`, and are repriced by trigger when the count changes; a sent price is never kept for them.

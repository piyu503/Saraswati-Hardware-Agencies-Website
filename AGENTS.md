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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Frontend catalogue prototype
- Use TanStack file routes and the existing Vite stack; the framework is fixed, even when an imported brief names React Router.
- Keep catalogue models and pure rules in `src/lib/catalogue.ts`, demo state in `src/lib/demo-store.tsx`, and shared public/admin UI in `src/components/` to isolate future integration work.
- Store source price columns as independent configurable price types; CASE, packing, carton quantities, tax headings and other attributes are not currency.
- Public product visibility requires both active and published; only active variants and prices effective today are displayed.
- Demo admin is simulated access only, not a security boundary. Do not add backend calls to this frontend prototype.
- Keep imported rate-list data in `src/data/` with source-page attributes; image assets use CDN pointers and ambiguous values require review rather than guessing.

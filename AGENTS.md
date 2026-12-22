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

## Project rules

- UI copy is Brazilian Portuguese; money is stored in cents and formatted with `formatBRL`. Why: one currency path avoids rounding bugs.
- Team data is read/written from the browser through the generated Cloud client under RLS (`is_member()` / `has_role()`); server functions (`src/lib/*.functions.ts` + `*.server.ts`) exist only for the company search (OpenStreetMap) and AI calls. Why: keys stay server-side, CRUD stays simple.
- Access = a row in `public.user_roles` (admin | vendedor). Signed-in users without a role see a waiting screen; admins grant roles in Configurações. Why: sign-in alone must not expose data.
- Every lead stage change goes through `changeStage` / `useStageChange`. Why: a concluded sale must always record its value.
- WhatsApp contact rules (opt-out list, minimum days between contacts, approval before opening) live in `src/lib/domain.ts` (`contactBlockReason`, `ensureCompliantMessage`) and are covered by `src/test/domain.test.ts`. Why: compliance rules must not be reimplemented per screen.
- AI is optional (`settings.use_ai`, off by default): lead analysis and first messages default to the rule-based `qualifyByRules` / `templateMessage` in `src/lib/domain.ts`; when on, AI calls go through `src/lib/ai.server.ts`. Why: the app must work without spending credits.
- Company data comes only from OpenStreetMap (`src/lib/osm.server.ts`: Nominatim/Photon + Overpass, no key); never seed or fabricate companies. Why: the owner wants a free search.
- When automations are paused (`settings.automations_paused`), search, lead analysis and message generation refuse on the server.

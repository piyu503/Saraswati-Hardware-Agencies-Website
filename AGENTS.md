## Frontend catalogue prototype
- Use TanStack file routes and the existing Vite stack; the framework is fixed, even when an imported brief names React Router.
- Keep catalogue models and pure rules in `src/lib/catalogue.ts`, demo state in `src/lib/demo-store.tsx`, and shared public/admin UI in `src/components/` to isolate future integration work.
- Store source price columns as independent configurable price types; CASE, packing, carton quantities, tax headings and other attributes are not currency.
- Public product visibility requires both active and published; only active variants and prices effective today are displayed.
- Demo admin is simulated access only, not a security boundary. Do not add backend calls to this frontend prototype.
- Keep imported rate-list data in `src/data/` with source-page attributes; image assets use CDN pointers and ambiguous values require review rather than guessing.

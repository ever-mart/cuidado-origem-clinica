This repository is **Cuidado Origem - Clínica**: the web panel that home care clinics use inside
the **Ecossistema Cuidado em Dia**, owned by the holding **Nexxiva**. Write code comments, docs and
UI text in Brazilian Portuguese, in plain language, as the sibling repositories do.

## Read first

- `docs/desenho-tecnico.md` — the technical design. Follow it; when a decision there is marked
  as pending, ask before building on it.
- In `ever-mart/cuidado-em-dia`: `docs/ecossistema-nexxiva.md` (product context) and
  `supabase/migrations/` (the real database).

## Hard rules

1. **No migrations here.** The database has one owner: `ever-mart/cuidado-em-dia`. Any table,
   function or RLS policy this panel needs is written there, as a new migration, following that
   repository's rules ("REGRA DE OURO: nunca altere esta migração depois de aplicada").
2. **Business rules live in the database** (Supabase functions and RLS), not in this panel. The
   panel calls RPC functions and reads what RLS allows. Never re-implement a permission check
   only on the client.
3. **No clinical data stored in the browser.** The panel is online-only: no local SQLite, no
   persistent caches of health data.
4. **Pure rules shared with the app** (agenda, projection of events, care items) come from the
   Cuidado em Dia code, pinned to a tagged version (see the design doc). Do not copy and fork them.
5. Login is by **CPF**, through the same `contas` Edge Function the app uses.

## Stack

Same as the sibling repositories: **Expo (React Native) for web**, Expo Router, TypeScript, Supabase
JS client, hosted on AWS Amplify. Match the `expo` major version used by `ever-mart/cuidado-em-dia`.

Expo ships breaking changes every SDK release. Before writing code that touches an Expo or React
Native API, read the major version of `expo` in `package.json` and fetch the matching versioned docs
(`https://docs.expo.dev/versions/v<major>.0.0/`), or start from https://docs.expo.dev/llms.txt.
Use `npx expo install <package>` to add packages. Run lint and typecheck before declaring a task done.

## Branches

Same flow as Cuidado em Dia: `main` is stable (only tested work), `desenvolvimento` is where work
happens, `ajuste/<nome>` for large or risky changes.

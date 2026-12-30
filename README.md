# bravynix-school-erp-admin

The BravyNix School ERP **website**: the **Super Admin console** and the schools' web version of the app.

- The console: onboarding, deactivating and reactivating Societies, a view of their Institutions, platform dues and
  pricing, access pause, messages to every school, forced app updates, AI reports and the audit log. Only Super Admins
  (at most three) use it, and it is in English.
- The school pages (`/school`): Society Owners, Institution Admins, teachers and parents do in a browser what their
  role does in the Flutter app, in the same four languages. Areas arrive phase by phase (PRD 6.5); so far sign-in,
  the role chooser, Home, Notifications, Profile and Institutions (list, details, logo, and for Owners add, edit and
  deactivate), Academic years, Period timings, Subjects, Grade bands, Fee receipt, Classes with their sections,
  Students (list, profile, add, edit, promote and upload from a file), Teachers / Staff (list, profile, add, edit,
  documents, subjects, other Institutions, class teacher and teaching), for teachers My students with their stars
  and exam results, My details and their exam papers with the marks of each, for Owners and Institution Admins
  Exams (names, datesheets, and results to publish or withdraw), a student's exam results, the marks sheets to
  verify, lock or cancel (and for Owners to unlock), and of the daily work the attendance register, a student's
  attendance calendar, the Diary, the Timetable (a teacher's own week, and the week of a section for those who
  arrange it) and Events and holidays (for Owners and Institution Admins: add, edit and delete, and for Owners move
  between the Society and an Institution), and for every role My Notes and My Checklists.

One sign-in page serves everyone: email and a 6-digit code, and for a Super Admin the authenticator code too.

Built with Next.js 16 (App Router, TypeScript) and **statically exported**: `npm run build`
writes plain HTML, CSS and JS to `out/`, which a static host serves (system design 6.1,
ADR-14). There is no Node server in production.

## Quick start

```bash
nvm use                 # Node 24 (.nvmrc)
npm ci
cp .env.example .env.local
npm run dev             # http://localhost:3001, expects the API on http://localhost:3000/v1
```

Run the backend (`bravynix-school-erp-backend`) with `docker compose up -d && npm run start:dev`
to sign in for real. The seeded Super Admin's email is in the backend's two-worlds seed; the
code arrives in Mailpit at http://localhost:8025.

| Script                 | What it does                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `npm run dev`          | Dev server on port 3001 (Turbopack)                                                      |
| `npm run build`        | Static export to `out/` plus its security headers; needs `NEXT_PUBLIC_APP_ENV` set       |
| `npm run build:local`  | The same, with `.env.development`: a local build for the e2e tests                       |
| `npm start`            | Serves `out/` on port 3001                                                               |
| `npm run lint`         | ESLint (Next core web vitals, TypeScript, project rules)                                 |
| `npm run typecheck`    | Generates typed routes, then `tsc --noEmit`                                              |
| `npm test`             | Vitest unit and component tests (jsdom)                                                  |
| `npm run test:e2e`     | Playwright in Chromium, Firefox and WebKit against `out/` from `build:local`, API mocked |
| `npm run format:check` | Prettier, with Tailwind class sorting                                                    |
| `npm run words`        | Copies the app's words into `src/words/generated`; the scripts above run it first        |

`npx playwright install chromium firefox webkit` fetches the browsers once. Where only Chromium
is installed (as in Claude Code cloud sessions), point Playwright at it and run that project:
`PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run test:e2e -- --project=chromium`. CI
runs all three.

## The words of the school pages

The school pages say what the phone app says. `scripts/words.mjs` copies the messages named in `src/words/keys.ts`
from the app's language files (its `main` branch on GitHub), so `dev`, `build`, `typecheck` and the tests need the
network. `APP_WORDS_REF` names another branch or commit, and `APP_WORDS_DIR` a local folder that holds the files,
such as `../bravynix-school-erp-app/lib/l10n/arb`. A read from GitHub that fails in passing is tried three times. A sentence the app has no use for goes in
`src/words/web/<language>.json`, in all four. A missing message, or a translation that names a value English does
not, fails the build.

## Security headers

A static export cannot send headers, so after each build `scripts/write-headers.mjs` writes the
list in `src/lib/security-headers.ts` next to the pages: `out/_headers` (the format Cloudflare
Pages and Netlify read) and `out/serve.json` (for `npm start` and the Playwright checks, so every
e2e spec runs under the real policy). The list holds a Content Security Policy (the page calls only
itself, the API and the R2 store, loads pictures only from the public file address and the store,
frames only the store for the preview of a private PDF, a local build also its API's own file store,
and nothing may frame it), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`
and, outside local builds, HSTS. Whatever host
serves the console must send them on every page; a host that reads neither file needs the same
list set in its own configuration. Check them on the live address with
`curl -sI https://admin.<domain>/login/`.

## Live checks against a real API

`npm run test:e2e:live` drives the built console in Chromium against a running backend: first
sign-in with authenticator setup, a wrong authenticator code, the refresh cookie surviving a
reload, log out, and "Start again" after five wrong codes, then the Societies screens (onboard, find,
edit, deactivate) and the Users page (Owner seats, block, change email, unlock). It exists because the other e2e specs
mock the API, so it is what proves the two repositories agree. Run it before changing anything
in `src/lib/auth`, `src/lib/api` or `src/features/auth`; CI does not run it.

It needs a **fresh** database (the first sign-in enrols the seeded Super Admins `sa1` and `sa2`)
and the backend started with a code echo. From the backend repository:

```bash
npm run db:migrate && npm run db:seed          # a new local database, two-worlds scenario
PORT=3000 CORS_ORIGINS=http://localhost:3001 OTP_DEV_ECHO=true EMAIL_DRIVER=memory npm start
```

Then here: `npm run build:local && npm run test:e2e:live`. The QA file `e2e-live/qa-users.spec.ts` is skipped unless `LIVE_DB` names the database (it runs `psql` as `postgres`, on `PGHOST` when set, and changes data: reseed before a rerun). The run takes about two minutes, because
the API makes a second code request for one email wait out its 60-second resend gap, and it allows three
code requests per email in 15 minutes, so the specs share one signed-in session per Super Admin.

## Configuration

Read at build time and inlined into the bundle, so each environment gets its own build.

| Variable                     | Example                             | Notes                                                                                                                                                                                                                  |
| ---------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`   | `https://api.bravynix.com/v1`       | Must include `/v1`. Required and `https` (never a local host) for staging and production builds, which fail otherwise; a local build defaults to `http://localhost:3000/v1`                                            |
| `NEXT_PUBLIC_FILES_BASE_URL` | `https://school-files.bravynix.com` | The backend's public file address (`R2_PUBLIC_BASE_URL`), the only place a deployed page loads pictures from. Required for staging and production builds, whose header step fails otherwise; not used by a local build |
| `NEXT_PUBLIC_APP_ENV`        | `local`, `staging`, `production`    | Required for every build, which fails without it. Shows an environment badge unless `production`                                                                                                                       |

`npm run dev` and `npm run build:local` read both from `.env.development`; `npm run build`
does not, so a deploy that forgets them fails instead of shipping a local build. Nothing secret
belongs here: everything `NEXT_PUBLIC_*` ends up in the browser.

### The API and the file store must allow the console's address

A deployed console signs in and uploads logos only once its own address is allowed in two places: `CORS_ORIGINS` on the
API, and the CORS policy of the public R2 bucket, because files go straight from the browser to the store. The steps are in
the backend's `docs/DEPLOY_GCP.md`, section 8. A sign-in or an upload that stops with `NETWORK_ERROR` usually means one
of them is missing.

The API must also be on the console's own domain (`api.<domain>` beside `admin.<domain>`), so build with that address:
the session cookie is `SameSite=Strict`, and with the API on another domain a page reload signs you out.

### Supported browsers

The current and previous major versions of Chrome, Edge, Firefox and Safari (Safari 16.4 or
later, the oldest Next.js 16 supports). All of them have Web Locks and BroadcastChannel, which
keep tabs from refreshing at once and sign every tab out together.

## Deploying

The console is hosted on Cloudflare Pages, beside the domain's DNS and the R2 file store. Pages reads `out/_headers`,
so every page carries the security headers above, and it costs nothing at this size. Do this once the API answers at
`api.<domain>` (the backend's `docs/DEPLOY_GCP.md`, step 7):

1. Cloudflare, Workers & Pages, Create, Pages, connect this repository. Production branch `main`, framework preset
   None, build command `npm run build`, build output directory `out`. Pages takes the Node version from `.nvmrc`.
2. Under the project's Settings, Variables and Secrets, for Production, add the three `NEXT_PUBLIC_*` variables
   (Configuration above): `https://api.<domain>/v1`, `https://school-files.bravynix.com` and `production`.
3. Under Settings, Builds, Branch control, set preview branches to None. A preview build would get no variables and
   fail, and the API would refuse its `*.pages.dev` address anyway.
4. Under Custom domains, add `admin.<domain>`. Cloudflare adds the DNS record and the certificate itself.
5. Allow the address on the API and on the public bucket (Configuration, "The API and the file store must allow the console's address"), then check the headers with
   `curl -sI https://admin.<domain>/login/` and sign in.

Each merge to `main` then builds and publishes the console; Deployments lists every build, and Rollback on an earlier
one restores it.

## Layout

```
src/
  app/                    Routes only (App Router). (auth) = sign-in, (console) = Super Admin, school = schools
  features/<module>/      Screens, forms and hooks for one module
  components/ui/          Design-system primitives: Button, fields (TextField, Select, MoneyField...),
                          DataTable, FilterBar, Tabs, KpiTile, Timeline, StatusChip... Shown on /gallery
                          (local and staging builds only)
  components/shell/       Sidebar, top bar, page header, session-ended, sign-in frame, placeholders
  lib/api/                The API client, envelope types, ApiError
  lib/auth/               Session provider, in-memory token store, auth calls
  lib/format/             Money (₹1,24,500.00, ₹6.8 L) and IST dates (DD-MM-YYYY HH:mm)
  config/navigation.ts    The console sidebar's destinations
  words/                  The school pages' words: the app's messages, the website's own, the language
e2e/                      Playwright specs and API mocks
```

## Rules every change follows

- **Static export only.** No middleware or proxy, server actions, cookies(), headers(),
  rewrites, or route handlers that need a server. Dynamic records use query parameters
  (`/societies/workspace/?id=...`) rather than `[id]` segments.
- **Security headers come from `src/lib/security-headers.ts`.** A new address the page must
  reach (another API, a file store) goes in its policy, or the browser blocks it.
- **The API is the security boundary.** The route guard (`features/auth/require-audience.tsx`) is a convenience; every call
  is authorised by the API's role policy.
- **Tokens stay in memory.** The access token lives in `lib/auth/token-store.ts`; the refresh
  token is an HttpOnly cookie the script never sees. ESLint blocks `localStorage` and
  `sessionStorage`. Only choices about the screen are remembered on the browser: the language, and the shortcuts.
- **School pages take their words from `useWords()`**, never written out, and a menu entry appears only once its area
  is finished.
- **All API calls go through `lib/api/client.ts`** (ESLint blocks bare `fetch`). It unwraps the
  envelope, maps errors to `ApiError`, refreshes once on `TOKEN_EXPIRED`, and sets the request
  id. Branch on `error.code`, never on `message`.
- **Input outlines use `border-field` (`#80878D`, 3.7:1 on white; WCAG 1.4.11 asks for 3:1), not the
  Stone 300 outline DESIGN.md section 12 lists (`#C9C5BB`, about 1.7:1).** Raise with the design owner if
  DESIGN.md should change.
- **Design tokens only** (DESIGN.md, "Quiet Ledger"). Colours, type sizes, radius and shadows
  come from `src/app/globals.css`; no hex values in components. One primary button per view.
  Status chips use the fixed `statusTone` mapping.
- **Money is a decimal string** from the API and is formatted without floating point. Dates and
  times are shown in IST.
- **No passwords anywhere.** Login is an email code, and for a Super Admin the authenticator code too.
- Comments cite the doc section they implement, e.g. "API design 6.2".

## Design references

- `school_erp_project/design/super-admin-console/DESIGN.md`: tokens, components, states
- `school_erp_project/design/super-admin-console/STITCH_PROMPT.md`: screen-by-screen layouts
- `school_erp_project/docs/API_DESIGN.md`: endpoints, envelope, error codes

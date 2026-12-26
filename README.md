# multi-tenant-management

A multi-tenant management platform for local businesses — restaurants today,
other trades (barbershops, salons, pet shops…) tomorrow. One system serves
many businesses: each tenant gets its own address (`/<slug>/`), its own
login, its own identity (name, logo, colors, WhatsApp, opening hours) and
fully isolated data. No per-order fees, no marketplace in the middle.

The current module is food service: online menu and ordering, owner panel,
kitchen display by station, waiter screen, courier screen and a loyalty
card (web card today, Google Wallet planned). It grew out of two production
systems for real restaurants in São Paulo, Brazil, which keep running
untouched while this platform is built beside them.

## Highlights

- **True tenant isolation, proven by tests.** Every tenant-owned table
  carries a `negocio_id` ("business id"); all tenant data access goes
  through a single gateway class that refuses to run without it and filters
  by it on every query. The test suite actively tries to break isolation —
  swapped slugs, guessed ids, tampered tokens, courier links, loyalty cards,
  photos, order-tracking links — and asserts everything is rejected.
- **The token decides, not the URL.** Per-user login (email + PBKDF2-hashed
  password) issues a signed HMAC token carrying `{ uid, nid, papel }`.
  Editing the slug in the address bar never opens another tenant's data.
- **Onboarding in minutes.** The platform admin registers a new business
  (name, slug, contact, colors, owner login) and it is live immediately with
  a sample menu — new customers are data, not deploys.
- **Identity as data.** Name, logo, colors and settings live in the database
  (`negocios` / `configuracoes` tables), not in code. One codebase, one
  database, one deploy for every customer.
- **Runs for free at small scale.** Cloudflare Pages + a single D1 database;
  the free tier (100k dynamic requests/day) covers hundreds of small
  businesses before a US$ 5/month plan is needed.
- **Accessible by default.** States are never distinguished by color alone —
  labels and symbols always accompany them.

## Architecture

| Layer | Choice |
|---|---|
| Hosting | Cloudflare Pages (static screens + Pages Functions) |
| Database | One Cloudflare D1 (SQLite) for all tenants |
| API | Single testable router in `lib/app.js`; `functions/api/[[path]].js` is a thin Pages adapter |
| Data access | `lib/banco.js` — `Acesso` gateway scoped by `negocio_id`; `Administracao` for the platform admin |
| Auth | `lib/auth.js` — PBKDF2 password hashing, HMAC-signed tokens, revocable per-tenant courier links |
| Frontend | Plain HTML/CSS/JS screens under `site/`, identity fetched from `/api/<slug>/loja` |
| Local dev | Zero-dependency Node server with built-in SQLite mimicking D1 |

Tenant screens: `/<slug>/` (home + menu), `/<slug>/pedido` (order tracking),
`/<slug>/fidelidade` (loyalty card), `/<slug>/painel` (owner panel),
`/<slug>/cozinha` (kitchen), `/<slug>/garcom` (waiter),
`/<slug>/motoboy` (courier) — plus `/admin/` for the platform operator.

## Run locally (no Cloudflare account, no cost)

```bash
node scripts/servidor-local.mjs   # http://localhost:8788
npm run teste                     # tenant-isolation test suite
```

Local demo seed (fictional businesses, **local demo credentials only** —
never used in production):

| Who | Address | Login |
|---|---|---|
| Platform admin | `/admin/` | `admin@demo.local` / `admin123` |
| Lanchonete Demo | `/lanchonete-demo/` | `dono@lanchonete-demo.local` / `demo1234` |
| Pizzaria Demo | `/pizzaria-demo/` | `dono@pizzaria-demo.local` / `demo1234` |

The local database is `dados-locais.sqlite` (git-ignored); delete it to
start over with a fresh demo seed.

## Roadmap

- Switch the two production restaurants' addresses onto the platform
  (data copy with count verification done first; old systems stay as
  rollback until the switch is approved).
- Multi-tenant Google Wallet loyalty cards (single issuer, one class per
  business); the web card already works.
- Automated, tested D1 backups; commercial landing page; product name and
  custom domain.
- New trade modules (e.g. barbershop scheduling) reusing the same tenant
  core — loyalty, customers and panel carry over.

## Deploying to Cloudflare

**Live since 2026-12-26:** https://multi-tenant-management.pages.dev
(Pages project + its own D1, `SEGREDO_TOKEN` secret and
`AMBIENTE=producao` set; real admin user created, demo seed stays
local-only). The two original restaurant systems keep running untouched
beside it until the address switch is approved.

Redeploy is a grouped direct upload: build the worker bundle with
`node scripts/build-worker.mjs`, upload the `site/` assets plus
`_worker.js` to the Pages project (direct-upload API or
`npx wrangler pages deploy site --project-name multi-tenant-management`
with `_worker.js` inside `site/`). GitHub Actions
(`.github/workflows/testes.yml`) runs the isolation suite on every push.

Docs: [migration](docs/migracao.md) ·
[Google Wallet](docs/google-wallet.md) · [backups](docs/backup.md)

---

## Em português 🇧🇷

Plataforma de **gestão multi-cliente** para negócios locais — restaurantes
hoje, outros ramos (barbearia, salão, pet shop…) amanhã. Um sistema só
atende vários negócios: cada um com endereço próprio (`/<slug>/`), login
próprio, identidade própria (nome, logo, cores, WhatsApp, horários) e dados
totalmente isolados dos outros. Sem taxa por pedido e sem marketplace no
meio.

O módulo atual é o de alimentação: cardápio e pedidos pelo site, painel do
dono, cozinha por estação, tela do garçom, tela do motoboy e cartão
fidelidade (web hoje, Google Wallet no plano). Nasceu de dois sistemas reais
em produção em São Paulo, que seguem no ar intocados enquanto a plataforma é
construída ao lado.

**Como rodar local:** `node scripts/servidor-local.mjs` e abrir
http://localhost:8788 (admin + dois negócios de demonstração, logins na
tabela acima — são senhas **só de demonstração local**).
**Testes:** `npm run teste` — a suíte prova o isolamento tentando invadir o
negócio vizinho por 16 rotas, ids chutados e token adulterado.

**Arquitetura em uma frase:** Cloudflare Pages + um único D1 para todos;
toda tabela de negócio tem `negocio_id`; nenhuma consulta a dado de negócio
acontece fora da classe `Acesso`, que exige a etiqueta e filtra por ela
sempre; quem manda no acesso é o token de login, não o endereço digitado.
Cliente novo é cadastro no painel `/admin/`, não deploy — e custa R$ 0 no
plano gratuito até centenas de negócios.

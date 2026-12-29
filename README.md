# multi-tenant-management

A multi-tenant management platform for local businesses — restaurants today,
other trades (barbershops, salons, pet shops…) tomorrow. One system serves
many businesses: each tenant gets its own address (`/<slug>/`), its own
login, its own identity (name, logo, colors, WhatsApp, opening hours) and
fully isolated data. No per-order fees, no marketplace in the middle.

The current module is food service: online menu and ordering, owner panel,
kitchen display by station, waiter screen, courier screen and a loyalty
card (web card today, Google Wallet planned). It grew out of two systems
built for friends' restaurants in São Paulo, Brazil — founding businesses
used for study and validation, not paying customers — which keep running
untouched while this platform is built beside them.

## Highlights

- **True tenant isolation, proven by tests.** Every tenant-owned table
  carries a `negocio_id` ("business id"); all tenant data access goes
  through a single gateway class that refuses to run without it and filters
  by it on every query. The test suite actively tries to break isolation —
  swapped slugs, guessed ids, tampered tokens, courier links, loyalty cards,
  photos, order-tracking links — and asserts everything is rejected.
- **The token decides, not the URL.** Per-user login (simple username or email + PBKDF2-hashed
  password) issues a signed HMAC token carrying `{ uid, nid, papel }`.
  Editing the slug in the address bar never opens another tenant's data.
- **Onboarding in minutes.** The platform admin registers a new business
  (name, slug, contact, colors, owner login) and it is live immediately with
  a sample menu — new businesses are data, not deploys. The owner logs in
  with a simple username or email; an owner email is **optional** at signup
  (it becomes required only when the business turns into a paying customer)
  and is kept for password recovery, bulk notices to owners and future
  billing/receipts — no email sending is implemented yet.
- **Identity as data.** Name, logo, colors and settings live in the database
  (`negocios` / `configuracoes` tables), not in code. One codebase, one
  database, one deploy for every business.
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
| Lanchonete Demo | `/lanchonete-demo/` | `lanchonete-demo` / `demo1234` |
| Pizzaria Demo | `/pizzaria-demo/` | `pizzaria-demo` / `demo1234` |

The local database is `dados-locais.sqlite` (git-ignored); delete it to
start over with a fresh demo seed.

## Roadmap

- Switch the two founding restaurants' addresses onto the platform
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
`node scripts/build-worker.mjs`, then direct-upload API — manifest with
the `site/` assets (including `_redirects`, hashes `sha256(content)[:32]`,
check-missing → upload → upsert-hashes) and `_worker.js` as a **form
field** of the deployment POST (branch `main`). Do NOT put `_worker.js`
in the manifest (it becomes a static file and the API dies) and do NOT
send `_redirects` as a form field (assets start 404ing). GitHub Actions
(`.github/workflows/testes.yml`) runs the isolation suite on every push.

Category hero videos live in `site/media/hero-<categoria>.mp4` (+ `.webp`
poster): restaurante, pizzaria, padaria, barbearia, salão and manicure —
720p, no audio, 0.45–0.76 MB each, generated with Muse Video and
compressed with ffmpeg. A new business is born with its category video as
hero background (`textos.videoHero`/`posterHero`); the poster shows
immediately and the video only loads without `prefers-reduced-motion`,
without data-saver and off very slow connections, pausing off-screen.
Genérico has no video. Founder businesses without stored `textos` keep
their current page. To restore/replace a video, drop the new file in
`site/media/` keeping the name (or point `videoHero` elsewhere) and
redeploy; originals were generated 2026-12-26 and compressed from
1280×720 masters kept outside the repo.

Category templates also carry a premium design layer (`body.premium`,
gated in `site/loja.js` to public pages of businesses with a stored
category + `textos`; founders without them keep their current page):
12-column grid, full-bleed hero video/photo (100svh on mobile too),
giant display typography with tight tracking, palette sampled from
each category poster (`PALETAS_FOTO` in `site/loja.js`), backdrop-blur
glass (top bar, seals and a glass action bar over the hero with
status + CTA), light scroll parallax (media vs. text, transform-only,
off with `prefers-reduced-motion`), bento grid for highlights/menu
items and staggered cascade entrances. Deploy note: asset endpoints are
`/pages/assets/{check-missing,upload,upsert-hashes}` (no account
prefix) and require an upload JWT from
`GET /accounts/{id}/pages/projects/{project}/upload-token` sent as
`Authorization: Bearer <jwt>` — upload the missing assets BEFORE
creating the deployment, or pages 500 until they land.

Manicure template also has an interactive realistic hand
(`site/media/mao-manicure.webp`, 800×1000, ~50 KB, AI-generated
2026-12-27): SVG nail masks calibrated over the photo paint each tapped
design on the hand, and a slot-machine lever draws five different designs,
one per finger (`site/manicure.js`, loaded only for the manicure
category). The webp is binary and does not travel through the GitHub
connector — it lives in the local commit and in the Pages deployment;
to restore it, regenerate a top-view hand photo with long almond nude
nails on a rose background, save it at that path and recalibrate the
`UNHAS` coordinates in `site/manicure.js` if the framing changes.

Tia Moça (founder) got her own pressed-sandwich hero on 2026-12-29:
`site/media/hero-tia-moca.mp4` (694 KB, 960×540, no audio, AI-generated
pressing a 28 cm X-Moça) + poster, real product photos
`site/media/tia-moca-*-real.webp` shown by the `textos.galeria` gallery
in `site/loja.js` (only businesses with a gallery in their record get
it), and category/textos stored in D1 so she also gets the premium
layer — menu, prices, loyalty (inactive) and Pix untouched. Binaries
do not travel through the GitHub connector; they live in the local
commit and the Pages deployment. Redeploy helper:
`node scripts/publicar.mjs` (manifest, check-missing, chunked upload
for large assets via a temporary D1 table, deployment branch main).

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
fidelidade (web hoje, Google Wallet no plano). Nasceu de dois sistemas de
restaurantes de amigos em São Paulo — negócios fundadores, usados para
estudo e validação, não clientes pagantes — que seguem no ar intocados
enquanto a plataforma é construída ao lado. O login do dono aceita usuário
simples (ex.: `tiamoca`) ou e-mail; os dois são únicos no sistema inteiro.
O e-mail do dono é **opcional** no cadastro — obrigatório só quando o
negócio virar pagante — e fica guardado para recuperação de senha, avisos
em massa aos donos e cobrança/recibo futuros (envio de e-mail ainda não
implementado).

**Como rodar local:** `node scripts/servidor-local.mjs` e abrir
http://localhost:8788 (admin + dois negócios de demonstração, logins na
tabela acima — são senhas **só de demonstração local**).
**Testes:** `npm run teste` — a suíte prova o isolamento tentando invadir o
negócio vizinho por 16 rotas, ids chutados e token adulterado.

**Arquitetura em uma frase:** Cloudflare Pages + um único D1 para todos;
toda tabela de negócio tem `negocio_id`; nenhuma consulta a dado de negócio
acontece fora da classe `Acesso`, que exige a etiqueta e filtra por ela
sempre; quem manda no acesso é o token de login, não o endereço digitado.
Negócio novo é cadastro no painel `/admin/`, não deploy — e custa R$ 0 no
plano gratuito até centenas de negócios. O cadastro pede a **categoria** (restaurante, padaria, barbearia, salão de
beleza, manicure ou outro/genérico) e o negócio nasce com textos, cores e
itens de exemplo neutros daquela categoria (`MODELOS_CATEGORIA` em
`lib/app.js`) — nunca com a cara de outro negócio; o dono edita depois no
painel. Restaurante/padaria usam o fluxo de pedido; barbearia/salão/
manicure são vitrine de serviços com agendamento pelo WhatsApp. A página
pública tem hero animado leve por categoria (CSS/JS próprio, só
transform/opacity, respeita `prefers-reduced-motion`) e espaço para vídeo
de fundo opcional por negócio (`textos.videoHero`) no futuro.

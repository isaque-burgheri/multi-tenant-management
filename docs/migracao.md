# Migração Tia Moça + Sabor de Família → multi-cliente

Preparado em 26/12/2026, **sem tocar em produção**: inspeção somente leitura
na Cloudflare + script pronto em `scripts/migrar-negocios.mjs`.
**Nada foi escrito no D1 novo.** Quem executa é o agente principal, com o
ok do Isaque.

## Como rodar (quando for a hora)

```bash
# 1) Conferência, só leitura e contagens:
CF_ACCOUNT_ID=<conta> CF_API_TOKEN=<token> node scripts/migrar-negocios.mjs --dry-run
# 2) Escrita no D1 novo (idempotente; pode rodar de novo sem duplicar):
CF_ACCOUNT_ID=<conta> CF_API_TOKEN=<token> node scripts/migrar-negocios.mjs --confirmar
```

Token: D1 (ler os antigos, editar o novo) + Workers KV Storage (ler).
Sem `--confirmar`, o script é dry-run por padrão. Ele recusa escrever se o
destino for um dos D1 antigos e imprime a conferência de contagens
antes/depois (com alerta de divergência).

O D1 novo **já existe** na conta: `multi-tenant-management`
(`cde66360-a593-4c02-933a-869e43246def`), vazio em 26/12/2026 — é o padrão
do script (`--d1-novo` troca). Atenção: o `wrangler.toml` local ainda tem
`database_id = "TROCAR-PELO-ID-DO-D1-NOVO"`; atualizar antes do deploy.

## O que foi encontrado (26/12/2026, somente leitura)

### Tia Moça — D1 `tia-moca-pedidos`, KV `tia-moca-dados`

| Tabela | Linhas | Observação |
|---|---|---|
| pedidos | 13 | 11 site + 2 mesa; 7 finalizado, 4 cancelado, **1 preparo + 1 pronto (vivos!)**; 13/12–21/12/2026 |
| cozinha_itens | 2 | marcas dos pedidos vivos |
| fidelidade_clientes | 1 | com `wallet_em` preenchido (cartão Wallet emitido), sem `saiu_em` |
| fidelidade_selos | 2 | 1 `usado` + 1 `estornado`, saldo ativo = **0** |
| fidelidade_premios | 1 | `resgatado`, declara 2 selos |
| fidelidade_erros | 0 | |
| wallet_sync | 8 | todos concluídos, 0 tentativas |

KV (14 chaves): `ajustes` (294 B), `cardapio` (12.296 B — 4 categorias,
38 itens), `cardapio-anterior` (12.295 B), `motoboy-chave` (14 B, chave
crua), 10× `frete:*` (cache). Sem `foto:*`, sem `pedidos-zerados`.
Nos ajustes: **fidelidade `ativo: false`** (selos 8, prêmio definido,
mínimo 0 — preservado como está) e **Pix ainda é o de exemplo**
(`exemplo: true`) — a dona nunca configurou o Pix real pelo painel.

Pages `tia-moca`: produção com D1/KV acima; variáveis só secretas
(`SENHA` + 4 do Google Wallet); preview sem bindings; `source: null` na
API (sem vínculo Git detectado — conferir como o deploy é feito hoje).

### Sabor de Família — D1 `sabor-de-familia-pedidos`, KV `sabor-de-familia-dados`

| Tabela | Linhas | Observação |
|---|---|---|
| pedidos | 1 | site/Entrega, status `novo` desde 22/12/2026 21:11 — provável teste esquecido |
| demais tabelas | 0 | fidelidade/cozinha/wallet vazios |

KV (2 chaves): só `frete:*` (cache). **Não há `cardapio`, `ajustes` nem
`motoboy-chave`** — o cardápio vivo é o de nascimento
(`site/cardapio.json` do repo, foto antiga, preços a confirmar) e os
ajustes são os padrões do `loja.js` (fidelidade inativa, Pix de exemplo).
O script grava esse cardápio de reserva em `configuracoes` como está,
sem "corrigir" preço nenhum, e não grava ajustes (o sistema novo usa os
padrões do cadastro; fidelidade nasce inativa).

Pages `sabor-de-familia`: produção com D1/KV acima e só `SENHA` secreta;
⚠️ **preview aponta para o mesmo D1/KV de produção** — qualquer deploy de
preview mexe nos dados reais. Corrigir ou ter cuidado.

### Identidade (vira cadastro em `negocios`)

- **Tia Moça**: `site/loja.js` do repo GitHub `Restaurante-Tia-Moca`
  (o snapshot local `~/workspace/tia-moca-etapa2` é anterior ao `loja.js`).
  Nome "Tia Moça Lanches", curto "Tia Moça", Rua Wilson Fernando
  S. Carvalho 13b, WhatsApp (11) 94698-3804, Instagram @tiamoca_ct,
  logo `/media/logo-fidelidade.png`, hero `/media/hero.webp`,
  ter–sáb 11:00–15:00, prefixo Wallet `TMF:`.
- **Sabor de Família**: `~/workspace/sabor-de-familia/repo/site/loja.js`.
  Rua Wilson Fernando São Carvalho 22, WhatsApp (11) 97957-2160,
  logo/hero `/media/logo.svg` + `/media/hero.svg`, seg–sáb 09:30–20:00,
  prefixo Wallet `SFF:`.

Todos os campos do `loja.js` têm coluna/JSON correspondente em `negocios`
(nome, nome_curto, cidade, endereco[], whatsapp, telefone_exibicao,
instagram, logo, hero, hero_alt, cores, horario, entrega, padroes,
wallet) — exceto `siteUrl`, que não tem coluna: o endereço passa a
derivar do slug. Os valores estão embutidos no script (conferidos em
26/12/2026; se um `loja.js` mudar antes da virada, atualizar o script).
Plano gravado: `fundador` (mudar se o Isaque decidir outro).

## Mapeamento

| Antigo | Novo | Como |
|---|---|---|
| `loja.js` | `negocios` (slug `tia-moca`/`sabor-de-familia`) | idempotente por slug; identidade existente não é sobrescrita |
| `pedidos` | `pedidos` + `negocio_id` | mesmas colunas; `codigo`/`chave` preservados (link de acompanhamento segue válido); id antigo → novo pelo `codigo` |
| `cozinha_itens` | idem + `negocio_id` | `pedido_id` remapeado; órfão é ignorado com aviso |
| `fidelidade_clientes` (PK `fone`) | `fidelidade_clientes` (id novo) | `codigo`/`chave` preservados (cartão segue válido); `telefone` = `fone`; `aceite_em`/`saiu_em`/`ip`/`wallet_em` não têm coluna — ficam só no banco antigo |
| `fidelidade_selos` (1 linha/selo, status) | lançamentos com `quantidade` assinada | `ativo` → +1; `usado` → +1 e o prêmio consome −N (N = selos `usado` ligados a ele); `estornado` → +1 e −1 `estorno`. Saldo novo = contagem de `ativo` do antigo. Marcador `migracao:selo#<id>` no motivo = idempotência |
| `fidelidade_premios` (sem código) | `fidelidade_premios` | `descricao`→`premio`, `resgatado_em`→`resgatado`, código gerado `MIG-<id antigo>` |
| KV `cardapio`, `cardapio-anterior`, `ajustes`, `pedidos-zerados` | `configuracoes` (mesma chave) | JSON como está |
| KV `motoboy-chave` (chave crua) | `configuracoes` `{versao: <chave antiga>}` | links do motoboy já distribuídos continuam valendo |
| KV `foto:<id>` (binário) | `fotos` (base64) | id novo determinístico de 16 hex (o antigo, 12 chars com possível `-`, não casa com a rota nova `/foto/[a-z0-9]{16}`); URLs `/api/foto/<id>` no cardápio são reescritas para `/api/<slug>/foto/<id novo>` |

Detalhe real encontrado: os 2 selos do Tia Moça apontam para
`pedido_id` 16 e 17, que **não existem mais** em `pedidos` (zerados/
apagados depois). O script migra esses selos com `pedido_id = NULL`.
Também é por isso que o consumo do prêmio usa os selos `usado` ligados
(1), e não o `selos = 2` declarado: saldo final 0, igual ao antigo.

## O que fica de fora, e por quê

- **`wallet_sync`** (8 linhas, todas concluídas): fila de sincronização do
  Google Wallet do sistema antigo; não existe no novo. Nada pendente nela.
- **`fidelidade_erros`** (0 linhas): log de erro; sem equivalente no novo.
- **KV `frete:*`**: cache de cálculo de frete, regenerável.
- **Segredos** (`SENHA`, chaves do Google Wallet): não são lidos nem
  copiados. O sistema novo usa login por usuário (`usuarios`) e o
  `SEGREDO_TOKEN` próprio; Wallet multi-cliente é fase própria.
- **Usuários/senhas dos donos**: o script de migração **não cria**. Depois,
  em 26/12/2026, o Isaque definiu logins de usuário simples para os dois
  negócios fundadores (amigos, não clientes pagantes) e eles foram criados
  no sistema novo; as senhas não ficam registradas aqui.

## Rollback (caminho de volta)

A migração só **copia**; os sistemas antigos não são alterados em nada.

1. Antes da virada de endereço: rollback = simplesmente não virar.
   Para limpar o destino: apagar os registros dos dois slugs no D1 novo
   (`DELETE FROM ... WHERE negocio_id IN (SELECT id FROM negocios WHERE slug IN ('tia-moca','sabor-de-familia'))`
   nas tabelas filhas e depois em `negocios`), ou apagar o D1 novo inteiro
   e recriar — ele só contém a migração.
2. Depois da virada: voltar o apontamento para os Pages antigos (que
   seguem no ar). Pedidos feitos no sistema novo nesse meio-tempo **não**
   voltam sozinhos — por isso a virada pede janela combinada (fora do
   horário de pico; Tia Moça fecha 15:00) e período de observação com os
   antigos de reserva, como no plano.
3. Reexecutar o script depois da virada é seguro para os dados antigos
   (idempotente), mas **não** sincroniza pedidos novos feitos no sistema
   antigo após a primeira cópia se o `codigo` já existir no novo
   (`INSERT OR IGNORE` preserva o que está no novo). Virada = congelar o
   antigo ou aceitar essa janela.

## Riscos e pendências para o Isaque decidir

1. **Logins dos donos no sistema novo**: criados em 26/12/2026 com usuário
   simples definido pelo Isaque (senhas fora de qualquer registro). Os dois
   são amigos/negócios fundadores de estudo, não clientes pagantes; qualquer
   acordo futuro depende de conversa com eles.
2. **Virada de endereço**: quando/como `tia-moca.pages.dev` e
   `sabor-de-familia.pages.dev` passam a apontar/redirecionar para o
   sistema novo (QR codes e links salvos). Decisão posterior, fora deste
   script.
3. **Logo/hero do Tia Moça** (`/media/logo-fidelidade.png`,
   `/media/hero.webp`) não existem no `site/media` do sistema novo (só há
   `logo.svg`/`hero.svg` genéricos, que servem ao Sabor). Subir os arquivos
   do Tia Moça (upload pelo painel/`fotos` ou arquivos por negócio) antes
   de mostrar o site novo à dona, senão a identidade quebra na tela.
4. **Pedidos vivos do Tia Moça** (1 preparo + 1 pronto em 26/12): migrar
   fora do horário de funcionamento, ou aceitar que o quadro da cozinha
   muda de sistema no meio do serviço.
5. **Pedido `novo` esquecido do Sabor** (22/12): migra como está; se for
   teste, cancelar no sistema antigo antes ou no novo depois.
6. **Pix do Tia Moça ainda é o de exemplo** nos ajustes migrados — a
   migração preserva; configurar o Pix real continua pendente com a dona,
   igual à validação da fidelidade (segue `ativo: false`).
7. **Preview do Sabor apontando para produção** (D1/KV): risco atual,
   independente da migração.
8. `wrangler.toml` do sistema novo: trocar o `database_id` placeholder
   pelo uuid real antes do primeiro deploy.

## Teste feito

Script validado offline com harness que simula a API da Cloudflare
(SQLite em memória, dados no formato real, incluindo selo órfão e foto no
KV): duas execuções seguidas produzem o mesmo estado (idempotente),
saldo de selos bate com os `ativo` do antigo, `codigo`/`chave` de pedido
e fidelidade preservados, chave do motoboy embrulhada em `{versao}`,
URL de foto reescrita e cardápio de reserva do Sabor aplicado.
**Não** foi executado contra a Cloudflare real (nem dry-run: o token é do
agente principal); o primeiro `--dry-run` real deve conferir as
contagens acima antes do `--confirmar`.

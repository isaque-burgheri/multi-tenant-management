#!/usr/bin/env node
// ============================================================================
// MIGRAÇÃO Tia Moça + Sabor de Família -> sistema multi-cliente (um D1 só).
//
// O que faz: lê os D1/KV ANTIGOS (somente leitura), cria os negócios
// `tia-moca` e `sabor-de-familia` no D1 NOVO e copia pedidos, cozinha,
// fidelidade (clientes/selos/prêmios), fotos e configurações
// (cardápio/ajustes/motoboy-chave), remapeando ids e preservando
// códigos e chaves (link de acompanhamento do pedido, cartão fidelidade
// e link do motoboy continuam valendo). No fim imprime a conferência de
// contagens antes/depois.
//
// Segurança:
// - Sem --confirmar, roda em --dry-run: só lê e conta, não escreve nada.
// - Recusa escrever se o D1 de destino for um dos D1 antigos.
// - Idempotente: rodar de novo não duplica (negócio por slug, pedido por
//   codigo, cliente por codigo/fone, prêmio por codigo MIG-<id antigo>,
//   selo pelo marcador "migracao:..." no motivo, config por chave).
// - Nunca apaga nem altera os sistemas antigos. Rollback = não virar o
//   endereço / apagar os registros migrados do D1 novo (ver docs/migracao.md).
//
// Uso:
//   CF_ACCOUNT_ID=... CF_API_TOKEN=... node scripts/migrar-negocios.mjs --dry-run
//   CF_ACCOUNT_ID=... CF_API_TOKEN=... node scripts/migrar-negocios.mjs --confirmar
// Opções: --d1-novo <uuid>  --cardapio-sabor <caminho>  --incluir-saiu
// Token precisa de: D1 (ler antigos, editar novo) + Workers KV Storage (ler).
// ============================================================================
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const CONFIRMAR = args.includes("--confirmar");
const DRY = !CONFIRMAR; // padrão seguro: sem --confirmar é dry-run
const INCLUIR_SAIU = args.includes("--incluir-saiu");
const argValor = (nome, padrao) => {
  const i = args.indexOf(nome);
  return i >= 0 && args[i + 1] ? args[i + 1] : padrao;
};

const ACCOUNT = process.env.CF_ACCOUNT_ID;
const TOKEN = process.env.CF_API_TOKEN;
if (!ACCOUNT || !TOKEN) {
  console.error("Defina CF_ACCOUNT_ID e CF_API_TOKEN no ambiente (não passe token por argumento).");
  process.exit(2);
}

// D1 novo já criado na conta (vazio em 26/12/2026). Confirmar antes de rodar.
const D1_NOVO = argValor("--d1-novo", "cde66360-a593-4c02-933a-869e43246def");

// Identidade vinda dos loja.js atuais (Tia Moça: repo Restaurante-Tia-Moca
// no GitHub; Sabor de Família: repo local). siteUrl não tem coluna no
// sistema novo — o endereço passa a derivar do slug.
const NEGOCIOS = [
  {
    slug: "tia-moca",
    d1Antigo: "53545450-00c1-4821-aad3-273cfa358ea4",
    kvAntigo: "30726592ffda46a48eb8949dd6fee582",
    cardapioReserva: null, // KV tem cardápio vivo; reserva não é necessária
    identidade: {
      nome: "Tia Moça Lanches", nomeCurto: "Tia Moça", cidade: "São Paulo",
      endereco: ["Rua Wilson Fernando S. Carvalho, 13b", "Conjunto Habitacional Sítio Conceição", "São Paulo – SP, 08473-000"],
      whatsapp: "5511946983804", telefoneExibicao: "(11) 94698-3804",
      instagram: "https://www.instagram.com/tiamoca_ct/",
      logo: "/media/logo-fidelidade.png", hero: "/media/hero.webp",
      heroAlt: "X-Moça, o lanche prensado da Tia Moça",
      cores: { marrom: "#2e1409", brasa: "#e8561f", brasaEsc: "#b83a10", creme: "#f6e9d6", papel: "#fff8ee", borda: "#e6d3bb", texto2: "#6b4a3a", verde: "#1f9d55", vermelho: "#c0392b" },
      horario: { fuso: "America/Sao_Paulo", dias: [2, 3, 4, 5, 6], abreMin: 660, fechaMin: 900, fechaTexto: "15:00" },
      entrega: { lat: -23.579305, lon: -46.3940278, raioKmPadrao: 7.2, taxa: { base: 5, kmBase: 3, porKm: 2 } },
      padroes: { pix: { chave: "pix-exemplo@tiamoca.invalid", nome: "Tia Moca Lanches", cidade: "Sao Paulo", exemplo: true }, avaliacao: "" },
      wallet: { issuerName: "Tia Moça Lanches", programName: "Tia Moça Lanches", logoAlt: "Logo da Tia Moça Lanches", prefixoCodigo: "TMF:" },
      plano: "fundador"
    }
  },
  {
    slug: "sabor-de-familia",
    d1Antigo: "a0ab1d66-da0c-466f-b540-d0f3640bfede",
    kvAntigo: "682ab1f357304b52bfd3e7e05c082486",
    // KV do Sabor NÃO tem cardápio/ajustes: o cardápio vivo é o de
    // nascimento (foto antiga, preços a confirmar — preservar como está).
    cardapioReserva: argValor("--cardapio-sabor",
      join(homedir(), "workspace/sabor-de-familia/repo/site/cardapio.json")),
    identidade: {
      nome: "Sabor de Família", nomeCurto: "Sabor de Família", cidade: "São Paulo",
      endereco: ["Rua Wilson Fernando São Carvalho, 22", "Conjunto Habitacional Sítio Conceição", "São Paulo – SP, 08473-000"],
      whatsapp: "5511979572160", telefoneExibicao: "(11) 97957-2160",
      instagram: "",
      logo: "/media/logo.svg", hero: "/media/hero.svg",
      heroAlt: "Sabor de Família — lanchonete e marmitex",
      cores: { marrom: "#3a2410", brasa: "#c96a1b", brasaEsc: "#9a4f10", creme: "#f6e9d6", papel: "#fff8ee", borda: "#e6d3bb", texto2: "#6b4a3a", verde: "#1f9d55", vermelho: "#c0392b" },
      horario: { fuso: "America/Sao_Paulo", dias: [1, 2, 3, 4, 5, 6], abreMin: 570, fechaMin: 1200, fechaTexto: "20:00" },
      entrega: { lat: -23.5779172, lon: -46.3915718, raioKmPadrao: 7.2, taxa: { base: 5, kmBase: 3, porKm: 2 } },
      padroes: { pix: { chave: "pix-exemplo@sabordefamilia.invalid", nome: "Sabor de Familia", cidade: "Sao Paulo", exemplo: true }, avaliacao: "" },
      wallet: { issuerName: "Sabor de Família", programName: "Sabor de Família", logoAlt: "Logo do Sabor de Família", prefixoCodigo: "SFF:" },
      plano: "fundador"
    }
  }
];

if (NEGOCIOS.some((n) => n.d1Antigo === D1_NOVO)) {
  console.error("ERRO: o D1 de destino é um dos D1 antigos. Migração abortada.");
  process.exit(2);
}

// DDL espelhado de lib/banco.js (manter em sincronia se o schema mudar).
const DDL = [
  `CREATE TABLE IF NOT EXISTS negocios (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, nome_curto TEXT NOT NULL DEFAULT '', cidade TEXT NOT NULL DEFAULT '', endereco TEXT NOT NULL DEFAULT '[]', whatsapp TEXT NOT NULL DEFAULT '', telefone_exibicao TEXT NOT NULL DEFAULT '', instagram TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', hero TEXT NOT NULL DEFAULT '', hero_alt TEXT NOT NULL DEFAULT '', cores TEXT NOT NULL DEFAULT '{}', horario TEXT NOT NULL DEFAULT '{}', entrega TEXT NOT NULL DEFAULT '{}', padroes TEXT NOT NULL DEFAULT '{}', wallet TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'ativo', plano TEXT NOT NULL DEFAULT '', criado INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS usuarios (id INTEGER PRIMARY KEY AUTOINCREMENT, negocio_id INTEGER REFERENCES negocios(id), nome TEXT NOT NULL DEFAULT '', email TEXT UNIQUE NOT NULL, senha_hash TEXT NOT NULL, papel TEXT NOT NULL DEFAULT 'dono', ativo INTEGER NOT NULL DEFAULT 1, criado INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS configuracoes (negocio_id INTEGER NOT NULL, chave TEXT NOT NULL, valor TEXT NOT NULL, atualizado INTEGER NOT NULL, PRIMARY KEY (negocio_id, chave))`,
  `CREATE TABLE IF NOT EXISTS pedidos (id INTEGER PRIMARY KEY AUTOINCREMENT, negocio_id INTEGER NOT NULL, codigo TEXT NOT NULL, origem TEXT NOT NULL, status TEXT NOT NULL, cliente TEXT, modo TEXT, endereco TEXT, pagamento TEXT, troco TEXT, obs TEXT, itens TEXT NOT NULL, total REAL NOT NULL DEFAULT 0, consultar INTEGER NOT NULL DEFAULT 0, ip TEXT, criado INTEGER NOT NULL, atualizado INTEGER NOT NULL, telefone TEXT, mesa TEXT, fechado TEXT, saiu TEXT, taxa REAL, km REAL, chave TEXT, bairro TEXT, lat REAL, lon REAL, fone TEXT, UNIQUE (negocio_id, codigo))`,
  `CREATE INDEX IF NOT EXISTS pedidos_neg_status ON pedidos(negocio_id, status, criado)`,
  `CREATE INDEX IF NOT EXISTS pedidos_neg_fone ON pedidos(negocio_id, fone)`,
  `CREATE INDEX IF NOT EXISTS pedidos_neg_ip ON pedidos(negocio_id, ip, criado)`,
  `CREATE TABLE IF NOT EXISTS cozinha_itens (negocio_id INTEGER NOT NULL, pedido_id INTEGER NOT NULL, indice INTEGER NOT NULL, pronto INTEGER NOT NULL DEFAULT 0, atualizado INTEGER NOT NULL, PRIMARY KEY (negocio_id, pedido_id, indice))`,
  `CREATE TABLE IF NOT EXISTS fidelidade_clientes (id INTEGER PRIMARY KEY AUTOINCREMENT, negocio_id INTEGER NOT NULL, codigo TEXT NOT NULL, chave TEXT NOT NULL, nome TEXT NOT NULL DEFAULT '', telefone TEXT NOT NULL DEFAULT '', fone TEXT NOT NULL DEFAULT '', criado INTEGER NOT NULL, atualizado INTEGER NOT NULL, UNIQUE (negocio_id, codigo), UNIQUE (negocio_id, fone))`,
  `CREATE TABLE IF NOT EXISTS fidelidade_selos (id INTEGER PRIMARY KEY AUTOINCREMENT, negocio_id INTEGER NOT NULL, cliente_id INTEGER NOT NULL, pedido_id INTEGER, tipo TEXT NOT NULL DEFAULT 'pedido', quantidade INTEGER NOT NULL DEFAULT 1, motivo TEXT NOT NULL DEFAULT '', criado INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS selos_pedido ON fidelidade_selos(negocio_id, pedido_id, tipo) WHERE pedido_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS fidelidade_premios (id INTEGER PRIMARY KEY AUTOINCREMENT, negocio_id INTEGER NOT NULL, cliente_id INTEGER NOT NULL, codigo TEXT NOT NULL, premio TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'disponivel', criado INTEGER NOT NULL, resgatado INTEGER, UNIQUE (negocio_id, codigo))`,
  `CREATE TABLE IF NOT EXISTS fotos (id TEXT PRIMARY KEY, negocio_id INTEGER NOT NULL, tipo TEXT NOT NULL, dados TEXT NOT NULL, criado INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS fotos_neg ON fotos(negocio_id)`
];

// ---------- API Cloudflare (REST) ----------
async function cf(metodo, caminho, corpo) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.success === false) {
    throw new Error(`${metodo} ${caminho} -> HTTP ${r.status}: ${JSON.stringify(j && j.errors || "").slice(0, 300)}`);
  }
  return j;
}
async function d1(db, sql, params = []) {
  const j = await cf("POST", `/d1/database/${db}/query`, { sql, params });
  return j.result[0].results;
}
async function kvChaves(ns) {
  const nomes = [];
  let cursor;
  do {
    const q = cursor ? `?limit=1000&cursor=${encodeURIComponent(cursor)}` : "?limit=1000";
    const j = await cf("GET", `/storage/kv/namespaces/${ns}/keys${q}`);
    nomes.push(...j.result.map((k) => k.name));
    cursor = j.result_info && j.result_info.cursor;
  } while (cursor);
  return nomes;
}
async function kvValor(ns, chave) { // texto ou null
  const r = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/storage/kv/namespaces/${ns}/values/${encodeURIComponent(chave)}`,
    { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`KV GET ${chave} -> HTTP ${r.status}`);
  return r.text();
}
async function kvValorBinario(ns, chave) {
  const r = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/storage/kv/namespaces/${ns}/values/${encodeURIComponent(chave)}`,
    { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`KV GET ${chave} -> HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

const TABELAS_ANTIGAS = ["pedidos", "cozinha_itens", "fidelidade_clientes",
  "fidelidade_selos", "fidelidade_premios", "fidelidade_erros", "wallet_sync"];
const COLS_PEDIDO = ["codigo", "origem", "status", "cliente", "modo", "endereco",
  "pagamento", "troco", "obs", "itens", "total", "consultar", "ip", "criado",
  "atualizado", "telefone", "mesa", "fechado", "saiu", "taxa", "km", "chave",
  "bairro", "lat", "lon", "fone"];

async function lerAntigo(neg) {
  const dados = {};
  for (const t of TABELAS_ANTIGAS) {
    try { dados[t] = await d1(neg.d1Antigo, `SELECT * FROM ${t}`); }
    catch (e) { dados[t] = []; console.warn(`  ! tabela ${t} ilegível no antigo: ${e.message}`); }
  }
  dados.kvNomes = await kvChaves(neg.kvAntigo);
  dados.kv = {};
  for (const chave of ["cardapio", "cardapio-anterior", "ajustes", "motoboy-chave", "pedidos-zerados"]) {
    if (dados.kvNomes.includes(chave)) dados.kv[chave] = await kvValor(neg.kvAntigo, chave);
  }
  dados.fotosKv = dados.kvNomes.filter((n) => n.startsWith("foto:"));
  return dados;
}

function resumoAntigo(neg, d) {
  const selosAtivos = d.fidelidade_selos.filter((s) => s.status === "ativo").length;
  console.log(`\n== ${neg.slug} (antigo) ==`);
  for (const t of TABELAS_ANTIGAS) console.log(`  ${t}: ${d[t].length}`);
  console.log(`  selos ativos (saldo esperado): ${selosAtivos}`);
  console.log(`  KV: ${d.kvNomes.length} chaves [${Object.keys(d.kv).join(", ") || "sem config"}]` +
    `, fotos: ${d.fotosKv.length}, frete-cache: ${d.kvNomes.filter((n) => n.startsWith("frete:")).length} (descartado)`);
  const saiu = d.fidelidade_clientes.filter((c) => c.saiu_em).length;
  if (saiu) console.log(`  ! ${saiu} cliente(s) de fidelidade com saiu_em ${INCLUIR_SAIU ? "(serão migrados: --incluir-saiu)" : "(NÃO serão migrados; use --incluir-saiu para forçar)"}`);
  return selosAtivos;
}

async function contagensNovo(negocioId) {
  const out = {};
  for (const t of ["pedidos", "cozinha_itens", "fidelidade_clientes", "fidelidade_selos", "fidelidade_premios", "fotos", "configuracoes"]) {
    const r = await d1(D1_NOVO, `SELECT COUNT(*) AS n FROM ${t} WHERE negocio_id = ?`, [negocioId]);
    out[t] = r[0].n;
  }
  const s = await d1(D1_NOVO,
    "SELECT COALESCE(SUM(quantidade),0) AS saldo FROM fidelidade_selos WHERE negocio_id = ?", [negocioId]);
  out.saldo_selos = s[0].saldo;
  return out;
}

async function migrar(neg, d) {
  const id = neg.identidade;
  // negócio (idempotente por slug; identidade existente NÃO é sobrescrita)
  await d1(D1_NOVO,
    `INSERT INTO negocios (slug, nome, nome_curto, cidade, endereco, whatsapp, telefone_exibicao,
       instagram, logo, hero, hero_alt, cores, horario, entrega, padroes, wallet, status, plano, criado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ativo', ?, ?)
     ON CONFLICT(slug) DO NOTHING`,
    [neg.slug, id.nome, id.nomeCurto, id.cidade, JSON.stringify(id.endereco), id.whatsapp,
     id.telefoneExibicao, id.instagram, id.logo, id.hero, id.heroAlt, JSON.stringify(id.cores),
     JSON.stringify(id.horario), JSON.stringify(id.entrega), JSON.stringify(id.padroes),
     JSON.stringify(id.wallet), id.plano, Date.now()]);
  const nid = (await d1(D1_NOVO, "SELECT id FROM negocios WHERE slug = ?", [neg.slug]))[0].id;
  console.log(`  negocio_id novo: ${nid}`);

  // pedidos (codigo/chave preservados -> link de acompanhamento segue válido)
  for (const p of d.pedidos) {
    await d1(D1_NOVO,
      `INSERT OR IGNORE INTO pedidos (negocio_id, ${COLS_PEDIDO.join(", ")})
       VALUES (?, ${COLS_PEDIDO.map(() => "?").join(", ")})`,
      [nid, ...COLS_PEDIDO.map((c) => p[c] ?? null)]);
  }
  const mapaPedido = new Map();
  for (const p of d.pedidos) {
    const r = await d1(D1_NOVO, "SELECT id FROM pedidos WHERE negocio_id = ? AND codigo = ?", [nid, p.codigo]);
    if (r.length) mapaPedido.set(p.id, r[0].id);
  }

  // cozinha
  for (const c of d.cozinha_itens) {
    const novoPedido = mapaPedido.get(c.pedido_id);
    if (!novoPedido) { console.warn(`  ! cozinha_itens órfão (pedido antigo ${c.pedido_id}) ignorado`); continue; }
    await d1(D1_NOVO,
      `INSERT INTO cozinha_itens (negocio_id, pedido_id, indice, pronto, atualizado) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(negocio_id, pedido_id, indice) DO UPDATE SET pronto = excluded.pronto, atualizado = excluded.atualizado`,
      [nid, novoPedido, c.indice, c.pronto, c.atualizado]);
  }

  // fidelidade: clientes (chave antiga era o fone; codigo/chave preservados)
  const clientes = d.fidelidade_clientes.filter((c) => INCLUIR_SAIU || !c.saiu_em);
  const mapaCliente = new Map(); // fone -> id novo
  for (const c of clientes) {
    await d1(D1_NOVO,
      `INSERT OR IGNORE INTO fidelidade_clientes (negocio_id, codigo, chave, nome, telefone, fone, criado, atualizado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [nid, c.codigo, c.chave, c.nome || "", c.fone, c.fone, c.criado, c.atualizado]);
    const r = await d1(D1_NOVO,
      "SELECT id FROM fidelidade_clientes WHERE negocio_id = ? AND codigo = ?", [nid, c.codigo]);
    if (r.length) mapaCliente.set(c.fone, r[0].id);
  }

  // prêmios ANTES dos selos (o consumo de selos referencia o prêmio).
  // Antigo não tinha codigo: gera MIG-<id antigo>, determinístico.
  for (const pr of d.fidelidade_premios) {
    const clienteId = mapaCliente.get(pr.fone);
    if (!clienteId) { console.warn(`  ! prêmio antigo ${pr.id} sem cliente migrado, ignorado`); continue; }
    await d1(D1_NOVO,
      `INSERT OR IGNORE INTO fidelidade_premios (negocio_id, cliente_id, codigo, premio, status, criado, resgatado)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nid, clienteId, `MIG-${pr.id}`, pr.descricao || "", pr.status, pr.criado, pr.resgatado_em ?? null]);
  }

  // selos: antigo = 1 linha por selo com status; novo = lançamento com
  // quantidade assinada (saldo = SUM). ativo -> +1; usado -> +1 e o prêmio
  // consome -N (linha tipo 'premio'); estornado -> +1 e -1 'estorno'.
  const lancar = async (clienteId, pedidoId, tipo, qtd, motivo, criado) => {
    const existe = await d1(D1_NOVO,
      "SELECT id FROM fidelidade_selos WHERE negocio_id = ? AND motivo = ?", [nid, motivo]);
    if (existe.length) return;
    await d1(D1_NOVO,
      `INSERT OR IGNORE INTO fidelidade_selos (negocio_id, cliente_id, pedido_id, tipo, quantidade, motivo, criado)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nid, clienteId, pedidoId, tipo, qtd, motivo, criado]);
  };
  for (const s of d.fidelidade_selos) {
    const clienteId = mapaCliente.get(s.fone);
    if (!clienteId) { console.warn(`  ! selo antigo ${s.id} sem cliente migrado, ignorado`); continue; }
    const pedidoNovo = s.pedido_id != null ? (mapaPedido.get(s.pedido_id) ?? null) : null;
    const tipo = s.origem === "pedido" ? "pedido" : "ajuste";
    await lancar(clienteId, pedidoNovo, tipo, 1,
      `migracao:selo#${s.id} ${s.motivo || ""}`.trim(), s.criado);
    if (s.status === "estornado") {
      await lancar(clienteId, pedidoNovo, "estorno", -1,
        `migracao:selo#${s.id}:estorno`, s.atualizado || s.criado);
    }
  }
  for (const pr of d.fidelidade_premios) {
    const clienteId = mapaCliente.get(pr.fone);
    if (!clienteId) continue;
    // Consumo = selos 'usado' ligados a este prêmio (não pr.selos: um selo
    // estornado depois do resgate faz os dois números divergirem, e o
    // saldo novo tem que bater com a contagem de selos 'ativo' do antigo).
    const usados = d.fidelidade_selos.filter(
      (s) => s.premio_id === pr.id && s.status === "usado").length;
    if (!usados) {
      if (pr.selos) console.warn(`  ! prêmio antigo ${pr.id} declara ${pr.selos} selos mas nenhum 'usado' ligado; consumo não lançado`);
      continue;
    }
    await lancar(clienteId, null, "premio", -usados,
      `migracao:premio#${pr.id} consumo de ${usados} selos`, pr.criado);
  }

  // fotos do KV (binário + metadata.tipo). Id antigo (12 chars, pode ter
  // '-') não casa com a rota nova /foto/[a-z0-9]{16}: gera id novo
  // determinístico e reescreve as URLs no cardápio migrado.
  const mapaFoto = new Map();
  for (const chaveKv of d.fotosKv) {
    const idAntigo = chaveKv.slice("foto:".length);
    const idNovo = createHash("sha256").update(`${neg.slug}:${idAntigo}`).digest("hex").slice(0, 16);
    mapaFoto.set(idAntigo, idNovo);
    const bin = await kvValorBinario(neg.kvAntigo, chaveKv);
    if (!bin) continue;
    // tipo real fica na metadata do KV (a API de valor não a devolve aqui);
    // fareja pelos bytes mágicos, padrão jpeg como no sistema antigo.
    const tipo = bin[0] === 0x89 ? "image/png" : bin[0] === 0x52 ? "image/webp" : "image/jpeg";
    await d1(D1_NOVO,
      "INSERT OR IGNORE INTO fotos (id, negocio_id, tipo, dados, criado) VALUES (?, ?, ?, ?, ?)",
      [idNovo, nid, tipo, bin.toString("base64"), Date.now()]);
  }

  // configurações (cardápio/ajustes/etc. do KV -> tabela configuracoes)
  const gravarConfig = async (chave, valorTexto) => {
    let valor;
    try { valor = JSON.parse(valorTexto); } catch { valor = valorTexto; }
    await d1(D1_NOVO,
      `INSERT INTO configuracoes (negocio_id, chave, valor, atualizado) VALUES (?, ?, ?, ?)
       ON CONFLICT(negocio_id, chave) DO UPDATE SET valor = excluded.valor, atualizado = excluded.atualizado`,
      [nid, chave, JSON.stringify(valor), Date.now()]);
  };
  for (const chave of ["cardapio", "cardapio-anterior", "ajustes", "pedidos-zerados"]) {
    if (d.kv[chave] != null) {
      let texto = d.kv[chave];
      for (const [velho, novo] of mapaFoto) {
        texto = texto.split(`/api/foto/${velho}`).join(`/api/${neg.slug}/foto/${novo}`);
      }
      await gravarConfig(chave, texto);
    }
  }
  if (d.kv["cardapio"] == null && neg.cardapioReserva && existsSync(neg.cardapioReserva)) {
    console.log(`  cardápio: KV vazio, usando reserva ${neg.cardapioReserva} (preços a confirmar, como está)`);
    await gravarConfig("cardapio", readFileSync(neg.cardapioReserva, "utf8"));
  }
  // motoboy: antigo guarda a chave crua; novo guarda {versao}. Embrulhar
  // preserva os links já distribuídos ao motoboy.
  if (d.kv["motoboy-chave"] != null) {
    const crua = d.kv["motoboy-chave"].trim();
    let versao = crua;
    try { const j = JSON.parse(crua); if (j && j.versao) versao = j.versao; } catch {}
    await gravarConfig("motoboy-chave", JSON.stringify({ versao }));
  }
  // Sem ajustes no KV (Sabor): não gravar nada — o sistema novo usa os
  // padrões do cadastro (fidelidade nasce inativa, Pix de exemplo).
  return nid;
}

async function main() {
  console.log(DRY ? "MODO DRY-RUN (só leitura; use --confirmar para escrever)"
                  : "MODO ESCRITA (--confirmar) no D1 novo " + D1_NOVO);
  const lidos = [];
  for (const neg of NEGOCIOS) {
    const d = await lerAntigo(neg);
    const saldoEsperado = resumoAntigo(neg, d);
    lidos.push({ neg, d, saldoEsperado });
  }
  // estado atual do destino (pode ainda não ter tabelas)
  let destinoPronto = true;
  try {
    const r = await d1(D1_NOVO, "SELECT slug FROM negocios ORDER BY slug");
    console.log(`\nDestino: negócios já existentes: [${r.map((x) => x.slug).join(", ") || "nenhum"}]`);
  } catch { destinoPronto = false; console.log("\nDestino: D1 novo ainda sem tabelas (serão criadas na escrita)."); }

  if (DRY) {
    console.log("\nDry-run concluído: nada foi escrito.");
    return;
  }
  for (const sql of DDL) await d1(D1_NOVO, sql);
  for (const { neg, d, saldoEsperado } of lidos) {
    console.log(`\nMigrando ${neg.slug}...`);
    const nid = await migrar(neg, d);
    const depois = await contagensNovo(nid);
    console.log(`  conferência ${neg.slug}:`, JSON.stringify(depois));
    const esperado = {
      pedidos: d.pedidos.length, cozinha_itens: d.cozinha_itens.length,
      fidelidade_clientes: d.fidelidade_clientes.filter((c) => INCLUIR_SAIU || !c.saiu_em).length,
      fidelidade_premios: d.fidelidade_premios.length, saldo_selos: saldoEsperado
    };
    for (const [k, v] of Object.entries(esperado)) {
      if (depois[k] !== v) console.warn(`  ! DIVERGÊNCIA ${k}: esperado ${v}, destino ${depois[k]} (reexecução idempotente pode explicar pedidos/clientes já existentes de outra origem)`);
    }
  }
  console.log("\nMigração concluída. Usuários/senhas dos donos NÃO são criados aqui (decisão do Isaque).");
}

main().catch((e) => { console.error("FALHOU:", e.message); process.exit(1); });

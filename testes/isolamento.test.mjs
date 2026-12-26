// Suíte de isolamento multi-cliente (Fase 2): o negócio A tenta, de
// propósito, ler/alterar/apagar dados do negócio B por todos os
// caminhos — slug trocado, id chutado, token adulterado, link de motoboy,
// código de fidelidade e foto. Tudo precisa ser barrado.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { bancoLocal } from "../scripts/banco-local.mjs";
import { atenderApi } from "../lib/app.js";
import { semearDemo, DEMO } from "../lib/seed-demo.js";
import { _reiniciarBanco } from "../lib/banco.js";

_reiniciarBanco();
const env = { BANCO: bancoLocal(":memory:"), AMBIENTE: "teste" };
const A = DEMO.negocios[0], B = DEMO.negocios[1];
let tokenA, tokenB, tokenAdmin, pedidoB, clienteFidB, fotoB;

async function chamar(metodo, caminho, { token, corpo, tipo } = {}) {
  const r = await atenderApi(new Request("http://teste" + caminho, {
    method: metodo,
    headers: { "Content-Type": tipo || "application/json",
               ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: corpo == null ? undefined : (tipo ? corpo : JSON.stringify(corpo))
  }), env);
  let dados = null;
  try { dados = await r.clone().json(); } catch {}
  return { status: r.status, dados };
}
const login = (slug, usuario, senha) =>
  chamar("POST", "/api/" + slug + "/login", { corpo: { usuario, senha } });

before(async () => {
  await semearDemo(env);
  tokenA = (await login(A.slug, A.donoUsuario, A.donoSenha)).dados.token;
  tokenB = (await login(B.slug, B.donoUsuario, B.donoSenha)).dados.token;
  tokenAdmin = (await chamar("POST", "/api/admin/login",
    { corpo: { email: DEMO.admin.email, senha: DEMO.admin.senha } })).dados.token;
  assert.ok(tokenA && tokenB && tokenAdmin, "logins demo funcionam");

  // B cria um pedido manual e um cliente de fidelidade (com regra ligada).
  const p = await chamar("POST", "/api/" + B.slug + "/pedidos", { token: tokenB, corpo: {
    cliente: "Cliente Secreto B", telefone: "(11) 98888-7777", modo: "Entrega",
    endereco: "Rua Secreta, 999", pagamento: "Pix",
    itens: [{ q: 1, nome: "X-Demo", preco: 22 }] } });
  pedidoB = p.dados.pedido;
  await chamar("PUT", "/api/" + B.slug + "/ajustes", { token: tokenB, corpo: {
    fidelidade: { ativo: true, selos: 2, premio: "Sobremesa", minimo: 0 } } });
  const f = await chamar("POST", "/api/" + B.slug + "/fidelidade/entrar",
    { corpo: { nome: "Cliente Secreto B", telefone: "(11) 98888-7777" } });
  clienteFidB = f.dados;
  const foto = await chamar("POST", "/api/" + B.slug + "/foto",
    { token: tokenB, corpo: new Uint8Array([137, 80, 78, 71]), tipo: "image/png" });
  fotoB = foto.dados.id;
});

test("identidade e cardápio são de cada negócio", async () => {
  const lojaA = await chamar("GET", "/api/" + A.slug + "/loja");
  const lojaB = await chamar("GET", "/api/" + B.slug + "/loja");
  assert.equal(lojaA.dados.nome, A.nome);
  assert.equal(lojaB.dados.nome, B.nome);
  assert.notEqual(lojaA.dados.cores.brasa, lojaB.dados.cores.brasa);
});

test("login do dono de A não entra no negócio B", async () => {
  const r = await login(B.slug, A.donoUsuario, A.donoSenha);
  assert.equal(r.status, 401);
});

test("token de A com slug de B é barrado em todas as rotas protegidas", async () => {
  const rotas = [
    ["GET", "/pedidos"], ["GET", "/cozinha"], ["GET", "/motoboy"],
    ["GET", "/relatorio?de=1&ate=9999999999999"], ["GET", "/clientes?fone=11988887777"],
    ["GET", "/fidelidade/painel"],
    ["PUT", "/cardapio", { categorias: [] }],
    ["PUT", "/ajustes", { raioKm: 1 }],
    ["PATCH", "/pedidos/" + pedidoB.id, { status: "cancelado" }],
    ["POST", "/cozinha", { pedidoId: pedidoB.id, indice: 0, pronto: true }],
    ["PATCH", "/motoboy/" + pedidoB.id, { acao: "entregue" }],
    ["POST", "/motoboy/acesso", { trocar: true }],
    ["POST", "/zerar", { confirma: "ZERAR" }],
    ["POST", "/fidelidade/resgatar", { q: "XXXX" }],
    ["POST", "/fidelidade/ajuste", { telefone: "11988887777", quantidade: 10 }],
    ["POST", "/fidelidade/painel", { acao: "reemitir", q: clienteFidB.codigo }]
  ];
  for (const [metodo, caminho, corpo] of rotas) {
    const r = await chamar(metodo, "/api/" + B.slug + caminho, { token: tokenA, corpo });
    assert.ok([401, 403].includes(r.status), metodo + " " + caminho + " deveria ser barrado, foi " + r.status);
  }
  // E o pedido de B continua intacto.
  const quadro = await chamar("GET", "/api/" + B.slug + "/pedidos", { token: tokenB });
  const achado = quadro.dados.pedidos.find((p) => p.id === pedidoB.id);
  assert.ok(achado && achado.status === "novo", "pedido de B intacto");
});

test("id chutado: A não alcança pedido de B nem pela própria rota", async () => {
  const r = await chamar("PATCH", "/api/" + A.slug + "/pedidos/" + pedidoB.id,
    { token: tokenA, corpo: { status: "cancelado" } });
  assert.equal(r.status, 404);
  const quadroA = await chamar("GET", "/api/" + A.slug + "/pedidos", { token: tokenA });
  assert.ok(!quadroA.dados.pedidos.some((p) => p.id === pedidoB.id), "quadro de A sem pedido de B");
  assert.ok(!JSON.stringify(quadroA.dados).includes("Cliente Secreto B"), "sem vazar nome de cliente de B");
});

test("relatório, clientes e fidelidade de A não mostram dados de B", async () => {
  const rel = await chamar("GET", "/api/" + A.slug + "/relatorio?de=1&ate=9999999999999", { token: tokenA });
  assert.ok(!JSON.stringify(rel.dados).includes("Cliente Secreto B"));
  const cli = await chamar("GET", "/api/" + A.slug + "/clientes?fone=11988887777", { token: tokenA });
  assert.equal(cli.dados.cliente, null);
  const fid = await chamar("GET", "/api/" + A.slug + "/fidelidade/painel", { token: tokenA });
  assert.ok(!JSON.stringify(fid.dados).includes("Cliente Secreto B"));
});

test("cartão fidelidade de B não abre na rota de A", async () => {
  const r = await chamar("GET", "/api/" + A.slug + "/fidelidade/cartao?c=" +
    clienteFidB.codigo + "&k=" + clienteFidB.chave);
  assert.equal(r.status, 404);
});

test("foto de B não abre na rota de A", async () => {
  const r = await chamar("GET", "/api/" + A.slug + "/foto/" + fotoB);
  assert.equal(r.status, 404);
  const ok = await chamar("GET", "/api/" + B.slug + "/foto/" + fotoB);
  assert.equal(ok.status, 200);
});

test("link de acompanhamento de B não abre em A", async () => {
  const r = await chamar("GET", "/api/" + A.slug + "/acompanhar?c=" + pedidoB.codigo + "&k=" + pedidoB.chave);
  assert.equal(r.status, 404);
});

test("token adulterado e token de motoboy de A não servem em B", async () => {
  const adulterado = tokenA.slice(0, -3) + "xyz";
  assert.equal((await chamar("GET", "/api/" + A.slug + "/pedidos", { token: adulterado })).status, 401);
  const motoA = (await chamar("POST", "/api/" + A.slug + "/motoboy/acesso",
    { token: tokenA, corpo: {} })).dados.token;
  assert.equal((await chamar("GET", "/api/" + B.slug + "/motoboy", { token: motoA })).status, 401);
  assert.equal((await chamar("GET", "/api/" + A.slug + "/motoboy", { token: motoA })).status, 200);
  // Motoboy não é equipe: não vê o quadro de pedidos.
  assert.equal((await chamar("GET", "/api/" + A.slug + "/pedidos", { token: motoA })).status, 403);
});

test("admin cadastra negócio novo e ele já funciona isolado", async () => {
  const novo = await chamar("POST", "/api/admin/negocios", { token: tokenAdmin, corpo: {
    nome: "Marmitas da Ana", whatsapp: "5511911112222", endereco: "Rua Nova, 10",
    donoNome: "Ana", donoUsuario: "ana-marmitas", donoEmailContato: "ana@marmitas.local", donoSenha: "ana12345",
    cores: { brasa: "#7a1fa2" } } });
  assert.equal(novo.status, 201);
  assert.equal(novo.dados.negocio.slug, "marmitas-da-ana");
  const loja = await chamar("GET", "/api/marmitas-da-ana/loja");
  assert.equal(loja.dados.nome, "Marmitas da Ana");
  assert.equal(loja.dados.cores.brasa, "#7a1fa2");
  const cardapio = await chamar("GET", "/api/marmitas-da-ana/cardapio");
  assert.ok(cardapio.dados.categorias.length >= 1, "cardápio de exemplo criado");
  const loginAna = await login("marmitas-da-ana", "ana-marmitas", "ana12345");
  assert.ok(loginAna.dados.token, "dona entra com usuário simples");
  const loginAnaEmail = await login("marmitas-da-ana", "ana@marmitas.local", "ana12345");
  assert.ok(loginAnaEmail.dados.token, "dona também entra pelo e-mail opcional");
  const listaAdmin = await chamar("GET", "/api/admin/negocios", { token: tokenAdmin });
  const anaLista = listaAdmin.dados.negocios.find((r) => r.slug === "marmitas-da-ana");
  assert.equal(anaLista.donoLogin, "ana-marmitas");
  assert.equal(anaLista.donoEmail, "ana@marmitas.local");
  // Ana não vê nada dos outros; os outros não veem nada dela.
  const quadroAna = await chamar("GET", "/api/marmitas-da-ana/pedidos", { token: loginAna.dados.token });
  assert.equal(quadroAna.dados.pedidos.length, 0);
  assert.equal((await chamar("GET", "/api/" + A.slug + "/pedidos",
    { token: loginAna.dados.token })).status, 403);
});

test("admin pausa negócio: público cai, dono ainda entra; reativar volta", async () => {
  const lista = await chamar("GET", "/api/admin/negocios", { token: tokenAdmin });
  const ana = lista.dados.negocios.find((r) => r.slug === "marmitas-da-ana");
  await chamar("PATCH", "/api/admin/negocios/" + ana.id, { token: tokenAdmin, corpo: { status: "pausado" } });
  assert.equal((await chamar("GET", "/api/marmitas-da-ana/loja")).status, 503);
  const loginAna = await login("marmitas-da-ana", "ana-marmitas", "ana12345");
  assert.equal(loginAna.status, 503); // login público também pausa (dono fala com o admin)
  await chamar("PATCH", "/api/admin/negocios/" + ana.id, { token: tokenAdmin, corpo: { status: "ativo" } });
  assert.equal((await chamar("GET", "/api/marmitas-da-ana/loja")).status, 200);
});

test("fluxo completo num negócio: pedido do site, cozinha, motoboy, selo", async () => {
  // Liga fidelidade em A e faz pedido do site (sem login).
  await chamar("PUT", "/api/" + A.slug + "/ajustes", { token: tokenA, corpo: {
    fidelidade: { ativo: true, selos: 2, premio: "Sobremesa", minimo: 0 } } });
  const site = await chamar("POST", "/api/" + A.slug + "/pedidos", { corpo: {
    cliente: "Maria", telefone: "(11) 97777-6666", modo: "Entrega",
    endereco: "Rua das Flores, 50", pagamento: "Pix", codigo: "ABCD", chave: "chave123",
    itens: [{ q: 2, nome: "X-Demo", preco: 22 }] } });
  assert.equal(site.status, 200);
  const quadro = await chamar("GET", "/api/" + A.slug + "/pedidos", { token: tokenA });
  const pedido = quadro.dados.pedidos.find((p) => p.codigo === "ABCD");
  assert.ok(pedido && pedido.total === 44);
  // Cozinha marca o item -> pronto.
  const coz = await chamar("POST", "/api/" + A.slug + "/cozinha",
    { token: tokenA, corpo: { pedidoId: pedido.id, indice: 0, pronto: true } });
  assert.equal(coz.dados.status, "pronto");
  // Motoboy sai e entrega -> finalizado + selo.
  const moto = (await chamar("POST", "/api/" + A.slug + "/motoboy/acesso",
    { token: tokenA, corpo: {} })).dados.token;
  assert.equal((await chamar("PATCH", "/api/" + A.slug + "/motoboy/" + pedido.id,
    { token: moto, corpo: { acao: "saiu" } })).status, 200);
  assert.equal((await chamar("PATCH", "/api/" + A.slug + "/motoboy/" + pedido.id,
    { token: moto, corpo: { acao: "entregue" } })).status, 200);
  const cartao = await chamar("POST", "/api/" + A.slug + "/fidelidade/entrar",
    { corpo: { nome: "Maria", telefone: "(11) 97777-6666" } });
  assert.equal(cartao.dados.cartao.selos, 1);
});

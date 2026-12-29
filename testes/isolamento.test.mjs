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
    nome: "Marmitas da Ana", categoria: "restaurante", whatsapp: "5511911112222", endereco: "Rua Nova, 10",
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
  // Público cai (cardápio 503); identidade responde sinalizando a pausa.
  assert.equal((await chamar("GET", "/api/marmitas-da-ana/cardapio")).status, 503);
  const lojaPausada = await chamar("GET", "/api/marmitas-da-ana/loja");
  assert.equal(lojaPausada.status, 200);
  assert.equal(lojaPausada.dados.pausado, true);
  // Dono ainda entra e trabalha com o negócio pausado.
  const loginAna = await login("marmitas-da-ana", "ana-marmitas", "ana12345");
  assert.equal(loginAna.status, 200);
  assert.equal((await chamar("GET", "/api/marmitas-da-ana/pedidos",
    { token: loginAna.dados.token })).status, 200);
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

test("admin exclui negócio de teste com tudo dele, sem tocar nos outros", async () => {
  const novo = await chamar("POST", "/api/admin/negocios", { token: tokenAdmin, corpo: {
    nome: "Cliente Teste Excluir", categoria: "outro", donoNome: "Teste", donoUsuario: "teste-excluir",
    donoSenha: "teste12345" } });
  assert.equal(novo.status, 201);
  const id = novo.dados.negocio.id;
  assert.equal(novo.dados.negocio.slug, "cliente-teste-excluir");
  const tokenTeste = (await login("cliente-teste-excluir", "teste-excluir", "teste12345")).dados.token;
  assert.ok(tokenTeste, "dono do teste entra");
  // Gera dados de verdade: pedido, fidelidade com cliente/selo e foto.
  await chamar("PUT", "/api/cliente-teste-excluir/ajustes", { token: tokenTeste, corpo: {
    fidelidade: { ativo: true, selos: 2, premio: "Brinde", minimo: 0 } } });
  const pedido = await chamar("POST", "/api/cliente-teste-excluir/pedidos", { token: tokenTeste, corpo: {
    cliente: "Cliente do Teste", telefone: "(11) 96666-5555", modo: "Entrega",
    endereco: "Rua Teste, 1", pagamento: "Pix", status: "finalizado",
    itens: [{ q: 1, nome: "Lanche da casa", preco: 20 }] } });
  assert.equal(pedido.status, 200);
  const foto = await chamar("POST", "/api/cliente-teste-excluir/foto",
    { token: tokenTeste, corpo: new Uint8Array([137, 80, 78, 71]), tipo: "image/png" });
  assert.equal(foto.status, 200);

  // Sem token de admin, não exclui. Com slug digitado errado, não exclui.
  assert.equal((await chamar("DELETE", "/api/admin/negocios/" + id,
    { token: tokenTeste, corpo: { confirmaSlug: "cliente-teste-excluir" } })).status, 401);
  assert.equal((await chamar("DELETE", "/api/admin/negocios/" + id,
    { token: tokenAdmin, corpo: { confirmaSlug: "errado" } })).status, 400);
  assert.equal((await chamar("GET", "/api/cliente-teste-excluir/loja")).status, 200,
    "continua no ar após tentativas barradas");

  // Exclusão certa: some o negócio e tudo que tinha a etiqueta dele.
  const excl = await chamar("DELETE", "/api/admin/negocios/" + id,
    { token: tokenAdmin, corpo: { confirmaSlug: "cliente-teste-excluir" } });
  assert.equal(excl.status, 200);
  assert.equal(excl.dados.excluido.slug, "cliente-teste-excluir");
  assert.ok(excl.dados.apagados.pedidos >= 1, "pedidos apagados");
  assert.ok(excl.dados.apagados.usuarios >= 1, "login do dono apagado");
  assert.ok(excl.dados.apagados.configuracoes >= 1, "cardápio/ajustes apagados");
  assert.equal((await chamar("GET", "/api/cliente-teste-excluir/loja")).status, 404);
  assert.equal((await login("cliente-teste-excluir", "teste-excluir", "teste12345")).status, 404);
  const lista = await chamar("GET", "/api/admin/negocios", { token: tokenAdmin });
  assert.ok(!lista.dados.negocios.some((r) => r.slug === "cliente-teste-excluir"), "fora da lista do admin");

  // Os outros negócios intactos: loja, pedido de B e login do admin.
  assert.equal((await chamar("GET", "/api/" + A.slug + "/loja")).status, 200);
  const quadroB = await chamar("GET", "/api/" + B.slug + "/pedidos", { token: tokenB });
  assert.ok(quadroB.dados.pedidos.some((p) => p.id === pedidoB.id), "pedido de B intacto após exclusão");
  assert.ok(lista.dados.negocios.some((r) => r.slug === A.slug), "A continua cadastrado");
  assert.ok(lista.dados.negocios.some((r) => r.slug === B.slug), "B continua cadastrado");

  // Endereço e login liberados: dá para cadastrar de novo com o mesmo slug.
  const deNovo = await chamar("POST", "/api/admin/negocios", { token: tokenAdmin, corpo: {
    nome: "Cliente Teste Excluir", categoria: "outro", donoUsuario: "teste-excluir", donoSenha: "teste12345" } });
  assert.equal(deNovo.status, 201);
  const limpeza = await chamar("DELETE", "/api/admin/negocios/" + deNovo.dados.negocio.id,
    { token: tokenAdmin, corpo: { confirmaSlug: "cliente-teste-excluir" } });
  assert.equal(limpeza.status, 200);
});

test("pausa do admin: público fora do ar, dono continua trabalhando", async () => {
  const novo = await chamar("POST", "/api/admin/negocios", { token: tokenAdmin, corpo: {
    nome: "Cliente Teste Pausa", categoria: "restaurante", donoUsuario: "teste-pausa", donoSenha: "teste12345" } });
  assert.equal(novo.status, 201);
  const id = novo.dados.negocio.id;
  const slug = novo.dados.negocio.slug;
  assert.equal((await chamar("GET", "/api/" + slug + "/cardapio")).status, 200, "público acessa ativo");

  const pausa = await chamar("PATCH", "/api/admin/negocios/" + id,
    { token: tokenAdmin, corpo: { status: "pausado" } });
  assert.equal(pausa.status, 200);

  // Público barrado: cardápio, ajustes, pedido e fidelidade.
  for (const [metodo, caminho, corpo] of [
    ["GET", "/cardapio"], ["GET", "/ajustes"],
    ["POST", "/pedidos", { cliente: "X", telefone: "11988887777", modo: "Retirada",
      pagamento: "Pix", itens: [{ q: 1, nome: "Item", preco: 10 }] }],
    ["POST", "/fidelidade/entrar", { nome: "X", telefone: "11988887777" }]
  ]) {
    const r = await chamar(metodo, "/api/" + slug + caminho, { corpo });
    assert.equal(r.status, 503, metodo + " " + caminho + " pausado deveria ser 503, foi " + r.status);
    assert.equal(r.dados.pausado, true);
  }
  // Identidade liberada, sinalizando a pausa para a página pública.
  const loja = await chamar("GET", "/api/" + slug + "/loja");
  assert.equal(loja.status, 200);
  assert.equal(loja.dados.pausado, true);

  // Dono loga mesmo pausado e usa o painel.
  const entrada = await login(slug, "teste-pausa", "teste12345");
  assert.equal(entrada.status, 200, "dono loga com negócio pausado");
  const token = entrada.dados.token;
  assert.ok(token);
  assert.equal((await chamar("GET", "/api/" + slug + "/pedidos", { token })).status, 200);
  assert.equal((await chamar("GET", "/api/" + slug + "/cardapio", { token })).status, 200);
  assert.equal((await chamar("GET", "/api/" + slug + "/ajustes", { token })).status, 200);

  // Reativar restaura o público.
  assert.equal((await chamar("PATCH", "/api/admin/negocios/" + id,
    { token: tokenAdmin, corpo: { status: "ativo" } })).status, 200);
  assert.equal((await chamar("GET", "/api/" + slug + "/cardapio")).status, 200, "público volta");
  assert.equal((await chamar("GET", "/api/" + slug + "/loja")).dados.pausado, false);

  // Limpeza.
  assert.equal((await chamar("DELETE", "/api/admin/negocios/" + id,
    { token: tokenAdmin, corpo: { confirmaSlug: slug } })).status, 200);
});

test("categoria obrigatória e modelo neutro por categoria, sem cara de outro negócio", async () => {
  // Sem categoria (ou categoria inventada) não cadastra.
  for (const corpo of [
    { nome: "Sem Categoria", donoUsuario: "sem-cat", donoSenha: "teste12345" },
    { nome: "Categoria Errada", categoria: "petshop", donoUsuario: "cat-errada", donoSenha: "teste12345" }
  ]) {
    assert.equal((await chamar("POST", "/api/admin/negocios",
      { token: tokenAdmin, corpo })).status, 400);
  }
  const proibidos = ["Sabor de Família", "Tia Moça", "Sítio Conceição",
    "Comida caseira, sabor de família", "Lanchonete e marmitex"];
  const casos = [
    { categoria: "restaurante", nome: "Restaurante Modelo", usuario: "rest-modelo",
      espera: "Cardápio de exemplo", naoEspera: ["Corte de exemplo", "Lorem ipsum", "Pão francês"] },
    { categoria: "pizzaria", nome: "Pizzaria Modelo", usuario: "pizza-modelo",
      espera: "Pizza de exemplo", naoEspera: ["Corte de exemplo", "Lorem ipsum", "Pão francês", "Esmaltação"] },
    { categoria: "padaria", nome: "Padaria Modelo", usuario: "pad-modelo",
      espera: "Pão francês de exemplo", naoEspera: ["Corte de exemplo", "Lorem ipsum", "Prato de exemplo"] },
    { categoria: "barbearia", nome: "Barbearia Modelo", usuario: "barb-modelo",
      espera: "Corte de exemplo", naoEspera: ["marmitex", "Prato de exemplo", "Lorem ipsum", "Esmaltação"] },
    { categoria: "salao", nome: "Salão Modelo", usuario: "salao-modelo",
      espera: "Escova de exemplo", naoEspera: ["marmitex", "Lorem ipsum", "Esmaltação", "Pão francês"] },
    { categoria: "manicure", nome: "Manicure Modelo", usuario: "mani-modelo",
      espera: "Esmaltação de exemplo", naoEspera: ["marmitex", "Lorem ipsum", "Escova", "Pão francês"] },
    { categoria: "outro", nome: "Negócio Genérico", usuario: "gen-modelo",
      espera: "Lorem ipsum", naoEspera: ["marmitex", "Corte de exemplo", "Prato de exemplo", "Esmaltação"] }
  ];
  for (const c of casos) {
    const novo = await chamar("POST", "/api/admin/negocios", { token: tokenAdmin, corpo: {
      nome: c.nome, categoria: c.categoria, donoUsuario: c.usuario, donoSenha: "teste12345" } });
    assert.equal(novo.status, 201, c.categoria + " cadastra");
    assert.equal(novo.dados.negocio.categoria, c.categoria);
    const slug = novo.dados.negocio.slug;
    const loja = await chamar("GET", "/api/" + slug + "/loja");
    assert.equal(loja.dados.nome, c.nome);
    assert.equal(loja.dados.categoria, c.categoria);
    assert.ok(loja.dados.textos && loja.dados.textos.titulo, "textos do modelo guardados");
    assert.ok(loja.dados.textos.hero, "hero animado da categoria guardado");
    if (c.categoria === "outro") {
      assert.ok(!loja.dados.textos.videoHero, "genérico nasce sem vídeo");
    } else {
      assert.equal(loja.dados.textos.videoHero, "/media/hero-" + c.categoria + ".mp4",
        c.categoria + " nasce com o vídeo dela");
      assert.equal(loja.dados.textos.posterHero, "/media/hero-" + c.categoria + ".webp",
        c.categoria + " nasce com o poster dela");
    }
    if (["barbearia", "salao", "manicure"].includes(c.categoria)) {
      assert.equal(loja.dados.textos.cta, "Agendar pelo WhatsApp");
      assert.equal(loja.dados.textos.servico, true);
    }
    const cardapio = await chamar("GET", "/api/" + slug + "/cardapio");
    const tudo = JSON.stringify(loja.dados) + JSON.stringify(cardapio.dados);
    assert.ok(tudo.includes(c.espera), c.categoria + " tem o modelo dela: " + c.espera);
    for (const proibido of proibidos) {
      assert.ok(!tudo.includes(proibido), c.categoria + " sem vazamento: " + proibido);
    }
    for (const nao of c.naoEspera) {
      assert.ok(!tudo.toLowerCase().includes(nao.toLowerCase()),
        c.categoria + " sem texto de outra categoria: " + nao);
    }
    // Limpeza: exclui o negócio do teste.
    const excl = await chamar("DELETE", "/api/admin/negocios/" + novo.dados.negocio.id,
      { token: tokenAdmin, corpo: { confirmaSlug: slug } });
    assert.equal(excl.status, 200);
  }
});

test("mão interativa só na manicure: loader gated por categoria e arquivo presente", async () => {
  const { readFile } = await import("node:fs/promises");
  const loja = await readFile(new URL("../site/loja.js", import.meta.url), "utf8");
  const mao = await readFile(new URL("../site/manicure.js", import.meta.url), "utf8");
  // Loader só carrega na categoria manicure, página pública, não pausado.
  assert.ok(loja.includes('LOJA.categoria === "manicure"'), "loader gated por categoria");
  assert.ok(loja.includes('sm.src = "/manicure.js"'), "loader aponta para /manicure.js");
  // O próprio arquivo também se recusa fora da manicure.
  assert.ok(mao.includes('LOJA.categoria !== "manicure"'), "manicure.js se recusa fora da categoria");
  // Interações prometidas existem no código.
  for (const trecho of ["Puxar a", "alavanca", "Cinco dedos, cinco designs", "mao-manicure.webp", "francesinha", "filha-unica", "amendoado",
                        "data-unha", "Agendar pelo WhatsApp com essa escolha",
                        "prefers-reduced-motion"]) {
    assert.ok(mao.includes(trecho), "mão interativa tem: " + trecho);
  }
});

test("premium: 8 termos de design só nos modelos com categoria", async () => {
  const { readFile } = await import("node:fs/promises");
  const loja = await readFile(new URL("../site/loja.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../site/index.html", import.meta.url), "utf8");
  // Gate: fundador sem categoria/textos não ganha body.premium.
  assert.ok(loja.includes('LOJA.categoria && LOJA.textos && !tela'),
    "premium gated por categoria+textos na página pública");
  assert.ok(loja.includes('classList.add("premium")'), "liga body.premium");
  // 4 paleta da foto + 5 barra de vidro + 6 parallax + 8 stagger no JS.
  for (const trecho of ["PALETAS_FOTO", "barra-vidro", "requestAnimationFrame",
                        "pre-stagger", "prefers-reduced-motion", "MutationObserver"]) {
    assert.ok(loja.includes(trecho), "loja.js premium tem: " + trecho);
  }
  // 1 grid 12, 2 full bleed, 3 display, 5 blur 24, 7 bento, 8 cascata no CSS.
  for (const trecho of ["repeat(12, 1fr)", "width: 100vw", "object-fit: cover",
                        "letter-spacing: -0.05em", "blur(24px)",
                        "grid-row: span 2", "calc(var(--i, 0) * 90ms)",
                        "body.premium .pre-stagger { opacity: 1"]) {
    assert.ok(html.includes(trecho), "CSS premium tem: " + trecho);
  }
  // Vídeo continua acima do poster e abaixo do gradiente.
  assert.ok(html.includes("body.premium .hero picture { z-index: -3; }"), "poster -3");
  assert.ok(html.includes("body.premium .hero video.fundo-video { z-index: -2; }"), "vídeo -2");
  // Galeria de fotos reais: só quem tem textos.galeria no cadastro.
  assert.ok(loja.includes("Array.isArray(LOJA.textos.galeria)"), "galeria gated por textos.galeria");
  assert.ok(html.includes(".galeria-grade"), "CSS da galeria real");
});

test("admin: sessão expirada tem código próprio e erro nunca é cru", async () => {
  // Sem token / token inválido: 401 com codigo para o painel voltar ao
  // login com aviso claro, em vez de mostrar erro técnico.
  const semToken = await chamar("POST", "/api/admin/minha-senha",
    { corpo: { senhaAtual: "x", senhaNova: "y123456" } });
  assert.equal(semToken.status, 401);
  assert.equal(semToken.dados.codigo, "sessao_expirada");
  const tokenRuim = await chamar("GET", "/api/admin/negocios", { token: "lixo.lixo" });
  assert.equal(tokenRuim.status, 401);
  assert.equal(tokenRuim.dados.codigo, "sessao_expirada");
  // Senha atual errada continua 401 SEM codigo: não é sessão expirada.
  const senhaErrada = await chamar("POST", "/api/admin/minha-senha",
    { token: tokenAdmin, corpo: { senhaAtual: "errada123", senhaNova: "y123456" } });
  assert.equal(senhaErrada.status, 401);
  assert.equal(senhaErrada.dados.codigo, undefined);
  assert.match(senhaErrada.dados.erro, /Senha atual incorreta/);

  const { readFile } = await import("node:fs/promises");
  const admin = await readFile(new URL("../site/admin/index.html", import.meta.url), "utf8");
  assert.ok(!admin.includes("alert(e.message)"), "sem alert com erro cru");
  for (const trecho of ["Não consegui falar com o servidor. Confira sua conexão e tente de novo.",
                        "Sua sessão expirou, entre de novo.",
                        "Tentar novamente", "sessao_expirada", "tratarErro"]) {
    assert.ok(admin.includes(trecho), "admin tem: " + trecho);
  }
});

test("acompanhar: link novo com slug e link antigo sem slug resolvem o negócio", async () => {
  // Link novo: /api/<slug>/acompanhar
  const novo = await chamar("GET", "/api/" + B.slug + "/acompanhar?c=" + pedidoB.codigo + "&k=" + pedidoB.chave);
  assert.equal(novo.status, 200);
  assert.equal(novo.dados.codigo, pedidoB.codigo);
  assert.equal(novo.dados.negocio.slug, B.slug);
  // Link antigo sem slug (o que quebrou em produção): resolve pelo
  // código+chave e devolve o slug para a página redirecionar.
  for (const rota of ["/api/acompanhar", "/api/pedido/acompanhar"]) {
    const antigo = await chamar("GET", rota + "?c=" + pedidoB.codigo + "&k=" + pedidoB.chave);
    assert.equal(antigo.status, 200, rota);
    assert.equal(antigo.dados.negocio.slug, B.slug, rota);
  }
  // Chave errada continua barrada também no caminho antigo.
  const errado = await chamar("GET", "/api/acompanhar?c=" + pedidoB.codigo + "&k=zzzzzzzz");
  assert.equal(errado.status, 404);
  // Geração de link nas telas já sai com slug.
  const { readFile } = await import("node:fs/promises");
  for (const arq of ["site/app.js", "site/painel/pedidos.js", "site/motoboy/motoboy.js"]) {
    const txt = await readFile(new URL("../" + arq, import.meta.url), "utf8");
    assert.ok(!txt.includes('origin + "/pedido/#"') && !txt.includes('href = "/pedido/#"'),
      arq + " sem link sem slug");
    assert.ok(txt.includes('window.SLUG + "/pedido/#"'), arq + " gera link com slug");
  }
});

test("matriz de rotas: link antigo sem slug resolve e link novo nasce com slug", async () => {
  const { readFile } = await import("node:fs/promises");
  const ler = (arq) => readFile(new URL("../" + arq, import.meta.url), "utf8");
  // Motoboy: token válido resolve o negócio; inválido é barrado.
  const acesso = await chamar("POST", "/api/" + B.slug + "/motoboy/acesso", { token: tokenB, corpo: {} });
  assert.ok(acesso.dados.token);
  const resolvido = await chamar("GET", "/api/motoboy/resolver-acesso", { token: acesso.dados.token });
  assert.equal(resolvido.status, 200);
  assert.equal(resolvido.dados.negocio.slug, B.slug);
  assert.equal((await chamar("GET", "/api/motoboy/resolver-acesso", { token: "lixo" })).status, 401);
  assert.equal((await chamar("GET", "/api/motoboy/resolver-acesso", { token: tokenB })).status, 401);
  // Fidelidade antiga sem slug resolve pelo código+chave; chave errada barra.
  const cartaoAntigo = await chamar("GET",
    "/api/fidelidade/fidelidade/cartao?c=" + clienteFidB.codigo + "&k=" + clienteFidB.chave);
  assert.equal(cartaoAntigo.status, 200);
  assert.equal(cartaoAntigo.dados.negocio.slug, B.slug);
  assert.equal((await chamar("GET",
    "/api/fidelidade/fidelidade/cartao?c=" + clienteFidB.codigo + "&k=erradaerradaerr1")).status, 404);
  // Reemitir link do cartão devolve caminho já com slug.
  const reemitido = await chamar("POST", "/api/" + B.slug + "/fidelidade/painel",
    { token: tokenB, corpo: { acao: "reemitir", q: clienteFidB.codigo } });
  assert.ok(reemitido.dados.caminho.startsWith("/" + B.slug + "/fidelidade/#"), reemitido.dados.caminho);
  // Geração de links nas telas: nenhum link de tela sem slug.
  const telas = ["painel", "cozinha", "garcom", "motoboy", "fidelidade", "pedido"];
  for (const arq of ["site/app.js", "site/painel/pedidos.js", "site/motoboy/motoboy.js",
                     "site/fidelidade/fidelidade.js", "site/painel/fidelidade.js"]) {
    const txt = await ler(arq);
    for (const tela of telas)
      assert.ok(!txt.includes('origin + "/' + tela + '/') && !txt.includes('replaceState(null, "", "/' + tela + '/'),
        arq + " sem link /" + tela + "/ sem slug");
  }
  assert.ok((await ler("site/painel/pedidos.js")).includes('window.SLUG + "/motoboy/#acesso="'));
  // Roteadores servem a tela certa sem slug (nunca a home genérica) e
  // slugs reservados cobrem todas as telas.
  for (const arq of ["scripts/build-worker.mjs", "scripts/servidor-local.mjs"]) {
    const txt = await ler(arq);
    assert.ok(txt.includes("TELAS.includes(partes[0])"), arq + " trata tela sem slug");
  }
  const app = await ler("lib/app.js");
  for (const reservado of ["admin", ...telas, "media", "vendor", "api"])
    assert.ok(app.includes('"' + reservado + '"'), "slug reservado: " + reservado);
  // loja.js resolve link antigo e mostra mensagem clara se não der.
  const loja = await ler("site/loja.js");
  assert.ok(loja.includes("resolver-acesso") && loja.includes("LINK_ANTIGO_SEM_NEGOCIO"));
});

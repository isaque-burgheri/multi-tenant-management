// ============================================================================
// API MULTI-CLIENTE — um roteador só para todos os negócios.
//
// Endereços: /api/<slug>/... (ex.: /api/tia-moca/pedidos)
//            /api/admin/...   (painel do administrador do produto)
//
// Regras de isolamento aplicadas aqui:
// 1. O slug da URL só diz QUAL negócio está sendo acessado publicamente.
// 2. Rota protegida exige token cujo nid seja EXATAMENTE esse negócio
//    (ou papel admin, nas rotas /api/admin). Slug trocado = 403.
// 3. Todo dado passa pela classe Acesso (lib/banco.js), que filtra por
//    negocio_id em cada consulta. Não há SQL solto neste arquivo.
// ============================================================================
import { prepararBanco, Acesso, Administracao } from "./banco.js";
import { hashSenha, conferirSenha, criarToken, lerToken, criarTokenMotoboy, json } from "./auth.js";

const STATUS = ["novo", "preparo", "pronto", "finalizado", "cancelado"];
export const OPERACAO_PADRAO = {
  pausado: false, mensagemPausa: "", limiteAtivos: 0, limiteJanela: 0, janelaMin: 30,
  preparoBaseMin: 20, preparoPorPedidoMin: 3, preparoTetoMin: 60,
  picoValor: 0, picoPercentual: 0, picoInicio: "", picoFim: "",
  cozinhaAlertaMin: 15, cozinhaAtrasoMin: 30
};
export const CORES_PADRAO = {
  marrom: "#3a2410", brasa: "#c96a1b", brasaEsc: "#9a4f10", creme: "#f6e9d6",
  papel: "#fff8ee", borda: "#e6d3bb", texto2: "#6b4a3a", verde: "#1f9d55", vermelho: "#c0392b"
};
// Modelos base por categoria: negócio novo nasce com textos, cores e
// itens NEUTROS da categoria escolhida — nunca com a cara de outro
// negócio. Para adicionar uma categoria, copie um bloco e ajuste.
// Os textos vão para a coluna `textos` do negócio e o dono edita depois.
export const MODELOS_CATEGORIA = {
  restaurante: {
    rotulo: "Restaurante / Lanchonete", hero: "ingredientes",
    cores: { ...CORES_PADRAO },
    textos: {
      videoHero: "/media/hero-restaurante.mp4", posterHero: "/media/hero-restaurante.webp",
      subtitulo: "Restaurante e lanchonete",
      titulo: "Comida boa, feita na hora.",
      lead: "Monte o pedido aqui e envie pelo WhatsApp. Troque estes textos de exemplo no painel.",
      selos: ["Pedido pelo WhatsApp", "Retirada no balcão", "Entrega na região"],
      cta: "Montar meu pedido", navItens: "Cardápio",
      itensTitulo: "Cardápio de exemplo",
      itensTexto: "Itens de exemplo — troque pelo seu cardápio no painel.",
      destaquesTitulo: "Por que pedir aqui",
      destaques: [
        { titulo: "Feito na hora", texto: "Texto de exemplo: conte aqui o que a sua cozinha faz de melhor." },
        { titulo: "Pedido fácil", texto: "Monte o pedido no site e envie pronto pelo WhatsApp." },
        { titulo: "Perto de você", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Do seu jeito", texto: "Deixe recados em cada item do pedido." }
      ]
    },
    cardapio: { categorias: [{
      nome: "Exemplos — edite no painel",
      itens: [
        { nome: "Prato de exemplo", descricao: "Troque pelo seu cardápio no painel.", preco: 25, estacao: "cozinha" },
        { nome: "Lanche de exemplo", descricao: "", preco: 20, estacao: "chapa" },
        { nome: "Bebida de exemplo", descricao: "", preco: 6, estacao: "bebidas" }
      ] }] }
  },
  barbearia: {
    rotulo: "Barbearia", hero: "poste", servico: true,
    cores: { marrom: "#171a21", brasa: "#b08d57", brasaEsc: "#8a6d3b", creme: "#ece7dd",
             papel: "#f7f4ec", borda: "#d8d0bf", texto2: "#5a5348", verde: "#1f9d55", vermelho: "#c0392b" },
    textos: {
      videoHero: "/media/hero-barbearia.mp4", posterHero: "/media/hero-barbearia.webp",
      subtitulo: "Barbearia",
      titulo: "Corte e barba, sem pressa.",
      lead: "Escolha o serviço de exemplo e chame no WhatsApp para agendar. Troque estes textos no painel.",
      selos: ["Agendamento pelo WhatsApp", "Corte e barba", "Atendimento com hora marcada"],
      cta: "Agendar pelo WhatsApp", ctaWhats: true, navItens: "Serviços",
      itensTitulo: "Serviços de exemplo",
      itensTexto: "Serviços e preços de exemplo — troque pelos seus no painel.",
      destaquesTitulo: "Por que cortar aqui",
      destaques: [
        { titulo: "Hora marcada", texto: "Texto de exemplo: como funciona o agendamento." },
        { titulo: "Corte do seu jeito", texto: "Texto de exemplo: estilos que a casa domina." },
        { titulo: "Perto de você", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Preço claro", texto: "Serviços com preço fechado, sem surpresa." }
      ]
    },
    cardapio: { categorias: [{
      nome: "Serviços de exemplo — edite no painel",
      itens: [
        { nome: "Corte de exemplo", descricao: "Preço de exemplo.", preco: 40, estacao: "atendimento" },
        { nome: "Barba de exemplo", descricao: "Preço de exemplo.", preco: 30, estacao: "atendimento" },
        { nome: "Corte + barba de exemplo", descricao: "Preço de exemplo.", preco: 60, estacao: "atendimento" }
      ] }] }
  },
  padaria: {
    rotulo: "Padaria", hero: "trigo",
    cores: { marrom: "#3d2812", brasa: "#d98e32", brasaEsc: "#b06f1d", creme: "#f9efdc",
             papel: "#fffaf0", borda: "#ecd9b8", texto2: "#71563a", verde: "#1f9d55", vermelho: "#c0392b" },
    textos: {
      videoHero: "/media/hero-padaria.mp4", posterHero: "/media/hero-padaria.webp",
      subtitulo: "Padaria e confeitaria",
      titulo: "Pão quentinho, todo dia.",
      lead: "Veja a vitrine de exemplo e faça sua encomenda pelo WhatsApp. Troque estes textos no painel.",
      selos: ["Encomenda pelo WhatsApp", "Pães e bolos", "Café da manhã"],
      cta: "Ver a vitrine", navItens: "Vitrine",
      itensTitulo: "Vitrine de exemplo",
      itensTexto: "Itens de exemplo — troque pela sua vitrine no painel.",
      destaquesTitulo: "Por que passar aqui",
      destaques: [
        { titulo: "Fornada do dia", texto: "Texto de exemplo: horários das fornadas." },
        { titulo: "Encomendas", texto: "Bolos e salgados sob encomenda pelo WhatsApp." },
        { titulo: "Perto de você", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Café passado na hora", texto: "Texto de exemplo: o que acompanha o café." }
      ]
    },
    cardapio: { categorias: [
      { nome: "Pães de exemplo — edite no painel", itens: [
        { nome: "Pão francês de exemplo", descricao: "Preço de exemplo.", preco: 1.5, estacao: "padaria" },
        { nome: "Pão de queijo de exemplo", descricao: "Preço de exemplo.", preco: 4, estacao: "padaria" } ] },
      { nome: "Bolos e doces de exemplo", itens: [
        { nome: "Bolo de exemplo (fatia)", descricao: "Preço de exemplo.", preco: 8, estacao: "confeitaria" },
        { nome: "Sonho de exemplo", descricao: "Preço de exemplo.", preco: 6, estacao: "confeitaria" } ] },
      { nome: "Salgados e café de exemplo", itens: [
        { nome: "Coxinha de exemplo", descricao: "Preço de exemplo.", preco: 7, estacao: "salgados" },
        { nome: "Café de exemplo", descricao: "Preço de exemplo.", preco: 5, estacao: "bebidas" } ] }
    ] }
  },
  salao: {
    rotulo: "Salão de beleza", hero: "brilho", servico: true,
    cores: { marrom: "#2c2130", brasa: "#a86a8a", brasaEsc: "#86536e", creme: "#f6eef2",
             papel: "#fbf7fa", borda: "#e3d3dd", texto2: "#63536b", verde: "#1f9d55", vermelho: "#c0392b" },
    textos: {
      videoHero: "/media/hero-salao.mp4", posterHero: "/media/hero-salao.webp",
      subtitulo: "Salão de beleza",
      titulo: "Seu cabelo, do seu jeito.",
      lead: "Veja os serviços de exemplo e agende pelo WhatsApp. Troque estes textos no painel.",
      selos: ["Agendamento pelo WhatsApp", "Corte e escova", "Coloração"],
      cta: "Agendar pelo WhatsApp", ctaWhats: true, navItens: "Serviços",
      itensTitulo: "Serviços de exemplo",
      itensTexto: "Serviços e preços de exemplo — troque pelos seus no painel.",
      destaquesTitulo: "Por que agendar aqui",
      destaques: [
        { titulo: "Hora marcada", texto: "Texto de exemplo: como funciona o agendamento." },
        { titulo: "Avaliação antes", texto: "Texto de exemplo: conversa antes de qualquer química." },
        { titulo: "Perto de você", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Preço claro", texto: "Serviços com preço fechado, sem surpresa." }
      ]
    },
    cardapio: { categorias: [{
      nome: "Serviços de exemplo — edite no painel",
      itens: [
        { nome: "Corte de exemplo", descricao: "Preço de exemplo.", preco: 60, estacao: "atendimento" },
        { nome: "Escova de exemplo", descricao: "Preço de exemplo.", preco: 50, estacao: "atendimento" },
        { nome: "Coloração de exemplo", descricao: "Preço de exemplo.", preco: 150, estacao: "atendimento" },
        { nome: "Hidratação de exemplo", descricao: "Preço de exemplo.", preco: 70, estacao: "atendimento" }
      ] }] }
  },
  manicure: {
    rotulo: "Manicure", hero: "unhas", servico: true,
    cores: { marrom: "#33222b", brasa: "#c25e7e", brasaEsc: "#9c4662", creme: "#faeff3",
             papel: "#fdf8fa", borda: "#ecd3dc", texto2: "#6e5560", verde: "#1f9d55", vermelho: "#c0392b" },
    textos: {
      videoHero: "/media/hero-manicure.mp4", posterHero: "/media/hero-manicure.webp",
      subtitulo: "Manicure e pedicure",
      titulo: "Unhas bonitas, sem pressa.",
      lead: "Veja os serviços de exemplo e agende pelo WhatsApp. Troque estes textos no painel.",
      selos: ["Agendamento pelo WhatsApp", "Mão e pé", "Esmaltação"],
      cta: "Agendar pelo WhatsApp", ctaWhats: true, navItens: "Serviços",
      itensTitulo: "Serviços de exemplo",
      itensTexto: "Serviços e preços de exemplo — troque pelos seus no painel.",
      destaquesTitulo: "Por que agendar aqui",
      destaques: [
        { titulo: "Hora marcada", texto: "Texto de exemplo: como funciona o agendamento." },
        { titulo: "Material esterilizado", texto: "Texto de exemplo: cuidados com higiene." },
        { titulo: "Perto de você", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Preço claro", texto: "Serviços com preço fechado, sem surpresa." }
      ]
    },
    cardapio: { categorias: [{
      nome: "Serviços de exemplo — edite no painel",
      itens: [
        { nome: "Mão de exemplo", descricao: "Preço de exemplo.", preco: 35, estacao: "atendimento" },
        { nome: "Pé de exemplo", descricao: "Preço de exemplo.", preco: 40, estacao: "atendimento" },
        { nome: "Esmaltação de exemplo", descricao: "Preço de exemplo.", preco: 25, estacao: "atendimento" },
        { nome: "Alongamento de exemplo", descricao: "Preço de exemplo.", preco: 120, estacao: "atendimento" }
      ] }] }
  },
  pizzaria: {
    rotulo: "Pizzaria", hero: "ingredientes",
    cores: { marrom: "#2b1408", brasa: "#c93a1b", brasaEsc: "#9a2a10", creme: "#f9e8d6",
             papel: "#fffaf0", borda: "#ecd3b8", texto2: "#71503a", verde: "#1f9d55", vermelho: "#c0392b" },
    textos: {
      videoHero: "/media/hero-pizzaria.mp4", posterHero: "/media/hero-pizzaria.webp",
      subtitulo: "Pizzaria",
      titulo: "Pizza quentinha, direto do forno.",
      lead: "Monte o pedido aqui e envie pelo WhatsApp. Troque estes textos de exemplo no painel.",
      selos: ["Pedido pelo WhatsApp", "Retirada no balcão", "Entrega na região"],
      cta: "Montar meu pedido", navItens: "Cardápio",
      itensTitulo: "Cardápio de exemplo",
      itensTexto: "Pizzas de exemplo — troque pelo seu cardápio no painel.",
      destaquesTitulo: "Por que pedir aqui",
      destaques: [
        { titulo: "Massa da casa", texto: "Texto de exemplo: conte aqui como é a sua massa." },
        { titulo: "Pedido fácil", texto: "Monte o pedido no site e envie pronto pelo WhatsApp." },
        { titulo: "Perto de você", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Do seu jeito", texto: "Meio a meio, borda recheada e recados em cada item." }
      ]
    },
    cardapio: { categorias: [{
      nome: "Pizzas de exemplo — edite no painel",
      itens: [
        { nome: "Pizza de exemplo", descricao: "Troque pelo seu cardápio no painel.", preco: 45, estacao: "forno" },
        { nome: "Pizza doce de exemplo", descricao: "", preco: 40, estacao: "forno" },
        { nome: "Bebida de exemplo", descricao: "", preco: 8, estacao: "bebidas" }
      ] }] }
  },
  outro: {
    rotulo: "Outro / Genérico", hero: "fundo",
    cores: { marrom: "#23272f", brasa: "#4a6fa5", brasaEsc: "#37567f", creme: "#eef1f5",
             papel: "#f8f9fb", borda: "#d4dae2", texto2: "#55606e", verde: "#1f9d55", vermelho: "#c0392b" },
    textos: {
      subtitulo: "Negócio local",
      titulo: "Bem-vindo.",
      lead: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Troque este texto de exemplo no painel.",
      selos: ["Atendimento pelo WhatsApp"],
      cta: "Ver itens", navItens: "Itens",
      itensTitulo: "Itens de exemplo",
      itensTexto: "Itens de exemplo — troque pelos seus no painel.",
      destaquesTitulo: "Sobre nós",
      destaques: [
        { titulo: "Exemplo um", texto: "Lorem ipsum dolor sit amet, consectetur adipiscing elit." },
        { titulo: "Exemplo dois", texto: "Lorem ipsum dolor sit amet, consectetur adipiscing elit." },
        { titulo: "Onde estamos", texto: "Texto de exemplo: bairro, cidade e horário de funcionamento." },
        { titulo: "Fale conosco", texto: "Chame no WhatsApp para saber mais." }
      ]
    },
    cardapio: { categorias: [{
      nome: "Exemplos — edite no painel",
      itens: [
        { nome: "Item de exemplo", descricao: "Troque pelos seus itens no painel.", preco: 10, estacao: "atendimento" }
      ] }] }
  }
};
export const CARDAPIO_EXEMPLO = MODELOS_CATEGORIA.restaurante.cardapio;

function txt(v, max) { return String(v == null ? "" : v).trim().slice(0, max); }
// Login do dono: usuário simples (ex.: tiamoca) OU e-mail. Os dois são
// únicos no sistema inteiro; a tela chama o campo de "Usuário ou e-mail".
function loginValido(v) {
  const login = txt(v, 120).toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(login) ||
    /^[a-z0-9][a-z0-9._-]{2,39}$/.test(login) ? login : "";
}
function loginDoCorpo(b) {
  return txt((b && (b.usuario || b.login || b.email)) || "", 120).toLowerCase();
}
function preco(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return isFinite(n) ? Math.round(Math.max(0, Math.min(10000, n)) * 100) / 100 : null;
}
export function foneDe(t) {
  let d = String(t || "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d.slice(0, 13);
}
function aleatorio(alfabeto, n) {
  let s = "";
  for (const x of crypto.getRandomValues(new Uint8Array(n))) s += alfabeto[x % alfabeto.length];
  return s;
}
const codigoNovo = () => aleatorio("ACDEFHJKMNPRTUVWXY34679", 4);
const chaveNova = () => aleatorio("abcdefghjkmnpqrstuvwxyz23456789", 8);
const codigoValido = (c) => typeof c === "string" && /^[A-Z0-9]{4}$/.test(c);
const chaveValida = (k) => typeof k === "string" && /^[a-z0-9]{8}$/.test(k);
export function slugValido(s) { return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(String(s || "")); }
export function slugDe(nome) {
  return String(nome || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}
async function resumoIp(ip) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("sr:" + ip));
  return btoa(String.fromCharCode(...new Uint8Array(h))).slice(0, 16);
}
function saida(r) {
  if (!r) return r;
  const { ip, negocio_id, ...resto } = r;
  return { ...resto, itens: JSON.parse(r.itens || "[]"), consultar: !!r.consultar,
           saiu: r.saiu ? Number(r.saiu) : null };
}
function limparPedido(b) {
  const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 80).map((i) => ({
    q: Math.max(1, Math.min(99, Math.round(Number(i && i.q) || 1))),
    nome: txt(i && i.nome, 80), opcao: txt(i && i.opcao, 40), preco: preco(i && i.preco),
    obs: txt(i && i.obs, 200), pessoa: txt(i && i.pessoa, 24),
    estacao: txt(i && i.estacao, 24).toLowerCase() || "cozinha"
  })).filter((i) => i.nome);
  let total = 0, consultar = 0;
  itens.forEach((i) => { if (i.preco == null) consultar = 1; else total += i.q * i.preco; });
  const entrega = txt(b.modo, 30) === "Entrega";
  const taxa = entrega ? preco(b.taxa) : null;
  const km = entrega && b.km != null && isFinite(Number(b.km))
    ? Math.round(Math.max(0, Math.min(500, Number(b.km))) * 10) / 10 : null;
  const coord = (v, max) => entrega && v != null && isFinite(Number(v)) && Math.abs(Number(v)) <= max && Number(v) !== 0
    ? Math.round(Number(v) * 10000) / 10000 : null;
  if (taxa != null) total += taxa;
  return {
    cliente: txt(b.cliente, 60), mesa: txt(b.mesa, 10),
    telefone: txt(b.telefone, 20).replace(/[^\d()+\s-]/g, ""), modo: txt(b.modo, 30),
    endereco: txt(b.endereco, 200), pagamento: txt(b.pagamento, 30), troco: txt(b.troco, 30),
    obs: txt(b.obs, 400), itens, total: Math.round(total * 100) / 100, consultar, taxa, km,
    lat: coord(b.lat, 90), lon: coord(b.lon, 180),
    fone: foneDe(b.telefone), bairro: entrega ? txt(b.bairro, 60) : ""
  };
}
function identidade(r) {
  const j = (v, padrao) => { try { return JSON.parse(v); } catch { return padrao; } };
  return {
    slug: r.slug, nome: r.nome, nomeCurto: r.nome_curto || r.nome, cidade: r.cidade,
    categoria: r.categoria || "", textos: j(r.textos, null),
    pausado: r.status !== "ativo",
    endereco: j(r.endereco, []), whatsapp: r.whatsapp, telefoneExibicao: r.telefone_exibicao,
    instagram: r.instagram, logo: r.logo, hero: r.hero, heroAlt: r.hero_alt,
    cores: { ...CORES_PADRAO, ...j(r.cores, {}) },
    horario: j(r.horario, { fuso: "America/Sao_Paulo", dias: [1,2,3,4,5,6], abreMin: 570, fechaMin: 1200, fechaTexto: "20:00" }),
    entrega: j(r.entrega, { lat: 0, lon: 0, raioKmPadrao: 7.2, taxa: { base: 5, kmBase: 3, porKm: 2 } }),
    padroes: j(r.padroes, { pix: { chave: "", nome: "", cidade: "", exemplo: true }, avaliacao: "" }),
    wallet: j(r.wallet, { issuerName: r.nome, programName: r.nome, logoAlt: "Logo de " + r.nome, prefixoCodigo: "SR:" })
  };
}
async function lerAjustes(acesso, rest) {
  const id = identidade(rest);
  const padrao = {
    pix: { chave: "", nome: "", cidade: "", exemplo: true, ...(id.padroes.pix || {}) },
    avaliacao: id.padroes.avaliacao || "",
    raioKm: (id.entrega && id.entrega.raioKmPadrao) || 7.2,
    fidelidade: { ativo: false, selos: 8, premio: "", minimo: 0 },
    operacao: { ...OPERACAO_PADRAO }
  };
  const a = await acesso.config("ajustes");
  if (!a) return padrao;
  return { ...padrao, ...a, pix: { ...padrao.pix, ...(a.pix || {}) },
           fidelidade: { ...padrao.fidelidade, ...(a.fidelidade || {}) },
           operacao: { ...OPERACAO_PADRAO, ...(a.operacao || {}) } };
}
function normalizarOperacao(b, atual) {
  const a = { ...OPERACAO_PADRAO, ...(atual || {}) };
  if (!b || typeof b !== "object") return a;
  const num = (v, min, max, p) => { const n = Number(v); return isFinite(n) ? Math.max(min, Math.min(max, n)) : p; };
  const int = (v, min, max, p) => Math.round(num(v, min, max, p));
  const hora = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")) ? String(v) : "";
  const tem = (k) => b[k] != null;
  return {
    pausado: tem("pausado") ? !!b.pausado : a.pausado,
    mensagemPausa: tem("mensagemPausa") ? txt(b.mensagemPausa, 200) : a.mensagemPausa,
    limiteAtivos: tem("limiteAtivos") ? int(b.limiteAtivos, 0, 500, a.limiteAtivos) : a.limiteAtivos,
    limiteJanela: tem("limiteJanela") ? int(b.limiteJanela, 0, 500, a.limiteJanela) : a.limiteJanela,
    janelaMin: tem("janelaMin") ? int(b.janelaMin, 5, 240, a.janelaMin) : a.janelaMin,
    preparoBaseMin: tem("preparoBaseMin") ? int(b.preparoBaseMin, 1, 180, a.preparoBaseMin) : a.preparoBaseMin,
    preparoPorPedidoMin: tem("preparoPorPedidoMin") ? int(b.preparoPorPedidoMin, 0, 60, a.preparoPorPedidoMin) : a.preparoPorPedidoMin,
    preparoTetoMin: tem("preparoTetoMin") ? int(b.preparoTetoMin, 5, 300, a.preparoTetoMin) : a.preparoTetoMin,
    picoValor: tem("picoValor") ? Math.round(num(b.picoValor, 0, 200, a.picoValor) * 100) / 100 : a.picoValor,
    picoPercentual: tem("picoPercentual") ? int(b.picoPercentual, 0, 200, a.picoPercentual) : a.picoPercentual,
    picoInicio: tem("picoInicio") ? hora(b.picoInicio) : a.picoInicio,
    picoFim: tem("picoFim") ? hora(b.picoFim) : a.picoFim,
    cozinhaAlertaMin: tem("cozinhaAlertaMin") ? int(b.cozinhaAlertaMin, 1, 240, a.cozinhaAlertaMin) : a.cozinhaAlertaMin,
    cozinhaAtrasoMin: tem("cozinhaAtrasoMin") ? int(b.cozinhaAtrasoMin, 1, 480, a.cozinhaAtrasoMin) : a.cozinhaAtrasoMin
  };
}
function taxaPorKm(regra, km) {
  if (km == null || !isFinite(km)) return null;
  const r = { base: 5, kmBase: 3, porKm: 2, ...(regra || {}) };
  return Math.round((km <= r.kmBase ? r.base : r.base + (km - r.kmBase) * r.porKm) * 100) / 100;
}
function previsao(op, fila, km, modo) {
  const o = { ...OPERACAO_PADRAO, ...(op || {}) };
  const preparoMin = Math.min(o.preparoTetoMin, o.preparoBaseMin + Math.max(0, fila || 0) * o.preparoPorPedidoMin);
  const deslocamentoMin = modo === "Entrega" && km != null && isFinite(km) ? Math.round(5 + km * 3) : 0;
  return { preparoMin, deslocamentoMin, totalMin: preparoMin + deslocamentoMin };
}
async function estadoCapacidade(acesso, op) {
  const o = { ...OPERACAO_PADRAO, ...(op || {}) };
  const fila = await acesso.filaCozinha(0);
  let aceitando = true, motivo = "";
  if (o.pausado) { aceitando = false; motivo = o.mensagemPausa || "Pedidos do site pausados no momento."; }
  else if (o.limiteAtivos && fila >= o.limiteAtivos) { aceitando = false; motivo = "Cozinha cheia no momento. Tente em alguns minutos."; }
  return { aceitando, motivo, fila, previsaoPreparoMin: previsao(o, fila, null, "").preparoMin };
}
// Rota sugerida (vizinho mais próximo a partir da loja): sugestão, não atribuição.
function rotaSugerida(pedidos, loja) {
  const pendentes = pedidos.filter((p) => p.modo === "Entrega" && p.status === "pronto" && !p.saiu && p.lat && p.lon);
  if (!pendentes.length || !loja || !loja.lat) return null;
  const dist = (a, b) => {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };
  const paradas = []; let atual = loja; const restam = [...pendentes];
  while (restam.length) {
    let melhor = 0, menor = Infinity;
    restam.forEach((p, i) => { const d = dist(atual, p); if (d < menor) { menor = d; melhor = i; } });
    const p = restam.splice(melhor, 1)[0];
    paradas.push({ id: p.id, posicao: paradas.length + 1,
                   kmTrecho: Math.round(menor * 10) / 10, minTrecho: Math.round(5 + menor * 3) });
    atual = p;
  }
  return { paradas };
}

// ---- fidelidade (selos) ----
async function seloDoPedido(acesso, rest, pedido) {
  try {
    const aj = await lerAjustes(acesso, rest);
    if (!aj.fidelidade.ativo || !pedido.fone || pedido.fone.length < 10) return { ok: true };
    if (aj.fidelidade.minimo && pedido.total < aj.fidelidade.minimo) return { ok: true };
    let cliente = await acesso.clienteFidelidadePorFone(pedido.fone);
    if (!cliente) {
      cliente = await acesso.criarClienteFidelidade({
        codigo: codigoNovo(), chave: chaveNova(), nome: pedido.cliente || "",
        telefone: pedido.telefone || "", fone: pedido.fone, agora: Date.now()
      });
    }
    await acesso.lancarSelo(cliente.id, pedido.id, "pedido", 1, "Pedido " + pedido.codigo);
    await talvezPremio(acesso, aj, cliente);
    return { ok: true };
  } catch (e) { return { ok: false, erro: "Fidelidade: " + String(e && e.message || e) }; }
}
async function estornarSelo(acesso, pedido) {
  try {
    if (!pedido.fone) return { ok: true };
    const cliente = await acesso.clienteFidelidadePorFone(pedido.fone);
    if (!cliente) return { ok: true };
    if (await acesso.seloDoPedidoExiste(pedido.id, "pedido") &&
        !(await acesso.seloDoPedidoExiste(pedido.id, "estorno"))) {
      await acesso.lancarSelo(cliente.id, pedido.id, "estorno", -1, "Estorno do pedido " + pedido.codigo);
    }
    return { ok: true };
  } catch (e) { return { ok: false, erro: "Fidelidade: " + String(e && e.message || e) }; }
}
async function talvezPremio(acesso, aj, cliente) {
  const saldo = await acesso.saldoSelos(cliente.id);
  const meta = aj.fidelidade.selos || 8;
  if (saldo >= meta) {
    await acesso.lancarSelo(cliente.id, null, "premio", -meta, "Completou o cartão");
    await acesso.criarPremio(cliente.id, codigoNovo(), aj.fidelidade.premio);
  }
}
async function cartaoSaida(acesso, aj, cliente) {
  const premios = (await acesso.premiosDoCliente(cliente.id)).map((p) => ({
    codigo: p.codigo, premio: p.premio, status: p.status, criado: p.criado, resgatado: p.resgatado
  }));
  return {
    codigo: cliente.codigo, nome: cliente.nome, selos: Math.max(0, await acesso.saldoSelos(cliente.id)),
    meta: aj.fidelidade.selos, premio: aj.fidelidade.premio, ativo: !!aj.fidelidade.ativo, premios
  };
}

// ============================================================================
// Roteador principal
// ============================================================================
export async function atenderApi(request, env) {
  const url = new URL(request.url);
  const partes = url.pathname.split("/").filter(Boolean); // ["api", slug|admin, ...resto]
  if (partes[0] !== "api" || partes.length < 2) return json({ erro: "Rota não encontrada." }, 404);
  const db = await prepararBanco(env);
  const adm = new Administracao(db);
  const metodo = request.method;
  const corpo = async () => { try { return await request.json(); } catch { return null; } };

  // ---------- painel do administrador do produto ----------
  if (partes[1] === "admin") {
    const resto = partes.slice(2).join("/");
    if (resto === "login" && metodo === "POST") {
      const b = await corpo() || {};
      const u = await adm.usuarioPorLogin(loginDoCorpo(b));
      await new Promise((r) => setTimeout(r, 300));
      if (!u || u.papel !== "admin" || !u.ativo || !(await conferirSenha(b.senha || "", u.senha_hash))) {
        return json({ erro: "Usuário ou senha incorretos." }, 401);
      }
      return json({ token: await criarToken(env, { uid: u.id, nid: null, papel: "admin" }), nome: u.nome });
    }
    const token = await lerToken(request, env);
    if (!token || token.papel !== "admin") {
      // codigo permite ao painel distinguir sessão expirada de outros 401
      // (ex.: "Senha atual incorreta." na troca da própria senha).
      return json({ erro: "Acesso de administrador necessário.", codigo: "sessao_expirada" }, 401);
    }

    if (resto === "minha-senha" && metodo === "POST") {
      const b = await corpo() || {};
      if (String(b.senhaNova || "").length < 6) return json({ erro: "A nova senha precisa de pelo menos 6 caracteres." }, 400);
      const u = await adm.usuarioPorId(token.uid);
      if (!u || u.papel !== "admin" || !u.ativo) return json({ erro: "Administrador não encontrado." }, 404);
      if (!(await conferirSenha(b.senhaAtual || "", u.senha_hash))) {
        return json({ erro: "Senha atual incorreta." }, 401);
      }
      await adm.trocarSenhaUsuario(u.id, await hashSenha(b.senhaNova));
      return json({ ok: true });
    }

    if (resto === "negocios" && metodo === "GET") {
      const lista = await adm.listarNegócios();
      return json({ negocios: lista.map((r) => ({
        id: r.id, slug: r.slug, nome: r.nome, status: r.status, plano: r.plano, criado: r.criado, categoria: r.categoria || "",
        whatsapp: r.whatsapp, donoLogin: r.dono_usuario || r.dono_email || "", donoUsuario: r.dono_usuario || "", donoEmail: r.dono_email || "", totalPedidos: r.total_pedidos, pedidos30d: r.pedidos_30d
      })) });
    }
    if (resto === "negocios" && metodo === "POST") {
      const b = await corpo() || {};
      const nome = txt(b.nome, 80);
      const categoria = txt(b.categoria, 30).toLowerCase();
      const modelo = MODELOS_CATEGORIA[categoria];
      if (!modelo) return json({ erro: "Escolha a categoria do negócio (restaurante, pizzaria, padaria, barbearia, salão, manicure ou outro)." }, 400);
      const slug = slugValido(b.slug) ? b.slug : slugDe(nome);
      if (!nome || !slugValido(slug) || ["admin","pedido","painel","cozinha","garcom","motoboy","fidelidade","media","vendor","api"].includes(slug)) return json({ erro: "Informe um nome válido para o negócio." }, 400);
      if (await adm.negocioPorSlug(slug)) return json({ erro: "Já existe um negócio com esse endereço (" + slug + ")." }, 409);
      const login = loginValido(b.donoUsuario || b.donoLogin || b.donoEmail);
      // E-mail do dono é OPCIONAL no cadastro: serve para recuperação de
      // senha, avisos em massa e cobrança/recibo quando virar pagante.
      // Sem e-mail, o cadastro não trava — o login é o usuário simples.
      const emailBruto = b.donoEmailContato || (b.donoUsuario || b.donoLogin ? b.donoEmail : "") || "";
      const email = emailBruto ? loginValido(emailBruto) : "";
      const senha = String(b.donoSenha || "");
      if (!login) return json({ erro: "Informe um usuário simples ou e-mail válido para o dono." }, 400);
      if (emailBruto && (!email || !email.includes("@"))) {
        return json({ erro: "O e-mail opcional do dono não parece válido." }, 400);
      }
      if (senha.length < 6) return json({ erro: "A senha do dono precisa de pelo menos 6 caracteres." }, 400);
      if (await adm.usuarioPorLogin(login)) return json({ erro: "Já existe um usuário com esse login." }, 409);
      if (email && email !== login && await adm.usuarioPorLogin(email)) {
        return json({ erro: "Já existe um usuário com esse e-mail." }, 409);
      }
      const cores = { ...modelo.cores };
      if (b.cores && typeof b.cores === "object") {
        for (const k of Object.keys(CORES_PADRAO)) {
          if (/^#[0-9a-f]{6}$/i.test(String(b.cores[k] || ""))) cores[k] = b.cores[k];
        }
      }
      const rest = await adm.criarNegocio({
        slug, nome, categoria,
        textos: { ...modelo.textos, hero: modelo.hero, servico: !!modelo.servico },
        nomeCurto: txt(b.nomeCurto, 40) || nome, cidade: txt(b.cidade, 60) || "São Paulo",
        endereco: Array.isArray(b.endereco) ? b.endereco.map((x) => txt(x, 120)).filter(Boolean).slice(0, 4)
                                            : [txt(b.endereco, 160)].filter(Boolean),
        whatsapp: String(b.whatsapp || "").replace(/\D/g, "").slice(0, 15),
        telefoneExibicao: txt(b.telefoneExibicao, 30), instagram: txt(b.instagram, 60),
        logo: txt(b.logo, 500), hero: txt(b.hero, 500), heroAlt: nome, cores,
        horario: { fuso: "America/Sao_Paulo", dias: [1,2,3,4,5,6], abreMin: 570, fechaMin: 1200, fechaTexto: "20:00" },
        entrega: { lat: Number(b.lat) || 0, lon: Number(b.lon) || 0, raioKmPadrao: 7.2, taxa: { base: 5, kmBase: 3, porKm: 2 } },
        padroes: { pix: { chave: "", nome: "", cidade: "", exemplo: true }, avaliacao: "" },
        wallet: { issuerName: nome, programName: nome, logoAlt: "Logo de " + nome, prefixoCodigo: "SR:" },
        plano: txt(b.plano, 40)
      });
      const dono = await adm.criarUsuario(rest.id, txt(b.donoNome, 80), login, await hashSenha(senha), "dono", email);
      const acesso = new Acesso(db, rest.id);
      await acesso.gravarConfig("cardapio", modelo.cardapio);
      await acesso.gravarConfig("motoboy-chave", { versao: chaveNova() });
      return json({ ok: true, negocio: { id: rest.id, slug: rest.slug, nome: rest.nome, categoria },
                    dono: { login: dono.usuario || dono.email, usuario: dono.usuario, email: dono.email }, endereco: "/" + rest.slug + "/" }, 201);
    }
    const mRest = /^negocios\/(\d+)$/.exec(resto);
    if (mRest && metodo === "PATCH") {
      const b = await corpo() || {};
      const sets = [], vals = [];
      if (b.status != null) {
        if (!["ativo", "pausado"].includes(b.status)) return json({ erro: "Status inválido." }, 400);
        sets.push("status = ?"); vals.push(b.status);
      }
      if (b.plano != null) { sets.push("plano = ?"); vals.push(txt(b.plano, 40)); }
      if (b.nome != null) { sets.push("nome = ?"); vals.push(txt(b.nome, 80)); }
      if (!sets.length) return json({ erro: "Nada para mudar." }, 400);
      const r = await adm.atualizarNegocio(Number(mRest[1]), sets, vals);
      if (!r) return json({ erro: "Negócio não encontrado." }, 404);
      return json({ ok: true, negocio: { id: r.id, slug: r.slug, nome: r.nome, status: r.status } });
    }
    if (mRest && metodo === "DELETE") {
      // Exclusão é irreversível: exige digitar o slug exato do negócio.
      // Pausar continua sendo a opção reversível.
      const negocio = await adm.negocioPorId(Number(mRest[1]));
      if (!negocio) return json({ erro: "Negócio não encontrado." }, 404);
      const b = await corpo() || {};
      if (txt(b.confirmaSlug || b.confirma, 60) !== negocio.slug) {
        return json({ erro: "Para excluir, digite o endereço exato do negócio: " + negocio.slug }, 400);
      }
      const r = await adm.excluirNegocio(negocio.id);
      return json({ ok: true, excluido: r.negocio, apagados: r.apagados });
    }
    const mSenha = /^negocios\/(\d+)\/senha-dono$/.exec(resto);
    if (mSenha && metodo === "POST") {
      const b = await corpo() || {};
      if (String(b.senha || "").length < 6) return json({ erro: "Senha com pelo menos 6 caracteres." }, 400);
      const dono = await adm.donoDoNegocio(Number(mSenha[1]));
      if (!dono) return json({ erro: "Negócio sem dono cadastrado." }, 404);
      const loginBruto = b.donoUsuario || b.donoLogin || b.usuario || b.login || "";
      const emailBruto = b.donoEmailContato || b.donoEmail || "";
      if (loginBruto || emailBruto) {
        const login = loginBruto ? loginValido(loginBruto) : "";
        const email = emailBruto ? loginValido(emailBruto) : "";
        if (loginBruto && !login) return json({ erro: "Informe um usuário simples ou e-mail válido para o dono." }, 400);
        if (emailBruto && (!email || !email.includes("@"))) {
          return json({ erro: "O e-mail opcional do dono não parece válido." }, 400);
        }
        for (const valor of [login, email]) {
          if (!valor) continue;
          const existente = await adm.usuarioPorLogin(valor);
          if (existente && existente.id !== dono.id) {
            return json({ erro: "Já existe um usuário com esse login." }, 409);
          }
        }
        await adm.trocarLoginUsuario(dono.id, login, email || null);
      }
      await adm.trocarSenhaUsuario(dono.id, await hashSenha(b.senha));
      return json({ ok: true });
    }
    return json({ erro: "Rota não encontrada." }, 404);
  }

  // ---------- rotas de um negócio ----------
  let slug = partes[1];
  let resto = partes.slice(2).join("/");
  let rest = null;
  // Link antigo de acompanhamento sem slug: /api/acompanhar ou
  // /api/pedido/acompanhar (a página antiga reescreve assim). Resolve o
  // negócio pelo código+chave do pedido e segue como rota dele.
  if (metodo === "GET" && (slug === "acompanhar" || (slug === "pedido" && resto === "acompanhar"))) {
    const c = url.searchParams.get("c") || "", k = url.searchParams.get("k") || "";
    if (!codigoValido(c) || !chaveValida(k)) return json({ erro: "Link inválido." }, 404);
    rest = await adm.negocioDoPedido(c, k);
    if (!rest) return json({ erro: "Pedido não encontrado. Confira o link." }, 404);
    slug = rest.slug; resto = "acompanhar";
  }
  // Link antigo do motoboy sem slug (/motoboy/#acesso=...): a página
  // pergunta aqui de qual negócio é o token e redireciona para
  // /<slug>/motoboy/#acesso=... Token inválido/trocado continua barrado.
  if (metodo === "GET" && slug === "motoboy" && resto === "resolver-acesso") {
    const t = await lerToken(request, env);
    if (!t || t.papel !== "motoboy" || !t.nid)
      return json({ erro: "Link de acesso inválido. Peça um link novo ao negócio." }, 401);
    const neg = await adm.negocioPorId(t.nid);
    if (!neg) return json({ erro: "Link de acesso inválido. Peça um link novo ao negócio." }, 401);
    const cfg = await new Acesso(db, neg.id).config("motoboy-chave");
    if (!cfg || t.chave !== cfg.versao)
      return json({ erro: "Link antigo. Peça um link novo ao negócio." }, 401);
    return json({ negocio: { slug: neg.slug, nome: neg.nome } });
  }
  // Link antigo do cartão fidelidade sem slug (/fidelidade/#CODIGO.chave):
  // a página reescreve para /api/fidelidade/cartao; resolve o negócio.
  if (metodo === "GET" && slug === "fidelidade" && resto === "fidelidade/cartao") {
    rest = await adm.negocioDoCartao(url.searchParams.get("c") || "", url.searchParams.get("k") || "");
    if (!rest) return json({ erro: "Cartão não encontrado. Confira o link." }, 404);
    slug = rest.slug; resto = "fidelidade/cartao";
  }
  if (!slugValido(slug)) return json({ erro: "Endereço inválido." }, 404);
  if (!rest) rest = await adm.negocioPorSlug(slug);
  if (!rest) return json({ erro: "Negócio não encontrado." }, 404);
  const acesso = new Acesso(db, rest.id);
  const token = await lerToken(request, env);
  // Quem manda é o token: nid precisa ser este negócio.
  const doNegocio = token && token.nid === rest.id && ["dono", "equipe"].includes(token.papel);
  const doMotoboy = token && token.nid === rest.id && token.papel === "motoboy";
  const exigirEquipe = () => doNegocio ? null
    : json({ erro: token ? "Este login é de outro negócio." : "Entre de novo com usuário e senha." }, token ? 403 : 401);
  // Pausa do admin: público fora do ar, equipe trabalhando normalmente.
  // Login e identidade ficam liberados mesmo pausado — sem isso o dono,
  // que ainda não tem token, era barrado na porta do próprio painel
  // (bug visto em produção em 26/12/2026). A página pública usa o
  // campo "pausado" da identidade para mostrar o aviso de fora do ar.
  const rotaLiberadaNaPausa =
    (resto === "login" && metodo === "POST") ||
    (resto === "loja" && metodo === "GET");
  if (rest.status !== "ativo" && !doNegocio && !doMotoboy && !rotaLiberadaNaPausa) {
    return json({ erro: "Este negócio está temporariamente fora do ar.", pausado: true }, 503);
  }

  if (resto === "loja" && metodo === "GET") return json(identidade(rest));

  if (resto === "login" && metodo === "POST") {
    const b = await corpo() || {};
    const u = await adm.usuarioPorLogin(loginDoCorpo(b));
    await new Promise((r) => setTimeout(r, 300));
    if (!u || !u.ativo || u.negocio_id !== rest.id || !(await conferirSenha(b.senha || "", u.senha_hash))) {
      return json({ erro: "Usuário ou senha incorretos para este negócio." }, 401);
    }
    return json({ token: await criarToken(env, { uid: u.id, nid: rest.id, papel: u.papel }),
                  nome: u.nome, negocio: rest.slug });
  }

  if (resto === "ajustes" && metodo === "GET") {
    const aj = await lerAjustes(acesso, rest);
    return json({ ...aj, estado: await estadoCapacidade(acesso, aj.operacao) });
  }
  if (resto === "ajustes" && metodo === "PUT") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo(); if (!b) return json({ erro: "Dados inválidos." }, 400);
    const atual = await lerAjustes(acesso, rest);
    const semAcento = (v, max) => txt(v, 60).normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9 .-]/g, "").slice(0, max);
    const chavePix = txt(b.pix && b.pix.chave, 77);
    let fidelidade = atual.fidelidade;
    if (b.fidelidade && typeof b.fidelidade === "object") {
      const selos = Math.round(Number(b.fidelidade.selos));
      const minimo = Number(b.fidelidade.minimo);
      fidelidade = {
        ativo: !!b.fidelidade.ativo,
        selos: isFinite(selos) ? Math.max(2, Math.min(50, selos)) : atual.fidelidade.selos,
        premio: txt(b.fidelidade.premio, 120),
        minimo: isFinite(minimo) ? Math.max(0, Math.min(10000, Math.round(minimo * 100) / 100)) : 0
      };
      if (fidelidade.ativo && !fidelidade.premio) {
        return json({ erro: "Para ligar o cartão fidelidade, escreva qual é o prêmio." }, 400);
      }
    }
    const novo = {
      pix: { chave: chavePix || atual.pix.chave,
             nome: semAcento(b.pix && b.pix.nome, 25) || atual.pix.nome,
             cidade: semAcento(b.pix && b.pix.cidade, 15) || atual.pix.cidade,
             exemplo: chavePix ? /exemplo|\.invalid$/i.test(chavePix) : atual.pix.exemplo },
      avaliacao: b.avaliacao == null ? atual.avaliacao
        : (/^https:\/\/[^\s]+$/.test(txt(b.avaliacao, 300)) ? txt(b.avaliacao, 300) : ""),
      raioKm: Math.max(1, Math.min(50, Math.round(Number(b.raioKm) * 10) / 10 || atual.raioKm)),
      fidelidade, operacao: normalizarOperacao(b.operacao, atual.operacao)
    };
    await acesso.gravarConfig("ajustes", novo);
    return json(novo);
  }

  if (resto === "cardapio" && metodo === "GET") {
    const cardapio = await acesso.config("cardapio");
    if (!cardapio) return json(null, 404);
    return json(cardapio);
  }
  if (resto === "cardapio" && metodo === "PUT") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo();
    if (!b || !Array.isArray(b.categorias)) return json({ erro: "Dados inválidos." }, 400);
    if (JSON.stringify(b).length > 500000) return json({ erro: "Cardápio grande demais." }, 400);
    const antes = await acesso.config("cardapio");
    if (antes) await acesso.gravarConfig("cardapio-anterior", antes);
    await acesso.gravarConfig("cardapio", b);
    return json({ ok: true });
  }

  if (resto === "foto" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const tipo = request.headers.get("Content-Type") || "";
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(tipo)) return json({ erro: "Envie uma imagem PNG, JPG, WebP ou SVG." }, 400);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.length || bytes.length > 1500000) return json({ erro: "Imagem vazia ou grande demais (máx. 1,5 MB)." }, 400);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const id = chaveNova() + chaveNova();
    await acesso.gravarFoto(id, tipo, btoa(bin));
    return json({ ok: true, id, url: "/api/" + slug + "/foto/" + id });
  }
  const mFoto = /^foto\/([a-z0-9]{16})$/.exec(resto);
  if (mFoto && metodo === "GET") {
    const f = await acesso.foto(mFoto[1]);
    if (!f) return json({ erro: "Foto não encontrada." }, 404);
    const bin = atob(f.dados); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(bytes, { headers: { "Content-Type": f.tipo, "Cache-Control": "public, max-age=86400" } });
  }

  if (resto === "frete" && metodo === "POST") {
    const b = await corpo() || {};
    const id = identidade(rest);
    const aj = await lerAjustes(acesso, rest);
    // Sem coordenadas da loja, a taxa fica "a combinar" (como no sistema atual).
    if (!id.entrega.lat || !id.entrega.lon) {
      return json({ erro: "Taxa a combinar com o negócio.", regra: id.entrega.taxa, raioKm: aj.raioKm });
    }
    const r = await calcularFrete(id, b.endereco, b.cep).catch(() => ({ erro: "O mapa não respondeu. Tente de novo em instantes." }));
    if (!r.erro && aj.raioKm && r.km > aj.raioKm) return json({ ...r, fora: true, raioKm: aj.raioKm, regra: id.entrega.taxa });
    const fila = await acesso.filaCozinha(0).catch(() => 0);
    const prev = r.erro ? null : previsao(aj.operacao, fila, r.km, "Entrega");
    return json({ ...r, taxaBase: r.taxa, pico: false, picoExtra: 0,
                  previsaoMin: prev ? prev.totalMin : null, previsao: prev, raioKm: aj.raioKm, regra: id.entrega.taxa });
  }

  if (resto === "pedidos" && metodo === "GET") {
    const negado = exigirEquipe(); if (negado) return negado;
    const agora = Date.now(), hoje = agora - ((agora - 3 * 3600e3) % 864e5);
    const pedidos = (await acesso.pedidosQuadro(hoje)).map(saida);
    return json({ pedidos, rota: rotaSugerida(pedidos, identidade(rest).entrega), agora });
  }
  if (resto === "pedidos" && metodo === "POST") {
    const b = await corpo();
    if (!b) return json({ erro: "Pedido inválido." }, 400);
    const p = limparPedido(b);
    if (!p.itens.length) return json({ erro: "O pedido não tem itens." }, 400);
    // Estação de cada item vem do cardápio deste negócio.
    const cardapio = await acesso.config("cardapio");
    if (cardapio && Array.isArray(cardapio.categorias)) {
      const porNome = {};
      for (const c of cardapio.categorias) for (const i of (c.itens || [])) {
        if (i && i.nome) porNome[String(i.nome).toLowerCase()] = i.estacao || "cozinha";
      }
      p.itens.forEach((i) => { i.estacao = porNome[i.nome.toLowerCase()] || i.estacao || "cozinha"; });
    }
    const agora = Date.now();
    if (!doNegocio) {
      if (p.cliente.length < 2) return json({ erro: "Informe o nome." }, 400);
      if (p.modo !== "Comer no local" && p.telefone.replace(/\D/g, "").length < 10) {
        return json({ erro: "Informe um telefone com DDD." }, 400);
      }
      const ip = await resumoIp(request.headers.get("CF-Connecting-IP") || "local");
      if (await acesso.pedidosRecentesDoIp(ip, agora - 10 * 60e3) >= 8) {
        return json({ erro: "Muitos pedidos seguidos." }, 429);
      }
      const codigo = codigoValido(b.codigo) ? b.codigo : codigoNovo();
      const jaExiste = await acesso.pedidoDoSite(codigo, ip);
      if (!jaExiste) {
        const aj = await lerAjustes(acesso, rest);
        const estado = await estadoCapacidade(acesso, aj.operacao);
        if (!estado.aceitando) return json({ erro: estado.motivo, pausado: true }, 503);
      }
      await acesso.inserirPedidoSite({ ...p, codigo, ip, agora,
        chave: chaveValida(b.chave) ? b.chave : chaveNova() });
      if (jaExiste && jaExiste.itens !== JSON.stringify(p.itens)) await acesso.limparMarcas(jaExiste.id);
      return json({ ok: true, codigo });
    }
    const status = STATUS.includes(b.status) ? b.status : "novo";
    for (let t = 0; t < 5; t++) {
      try {
        const r = await acesso.inserirPedidoManual({ ...p, codigo: codigoNovo(), agora, status,
          origem: p.mesa ? "mesa" : "manual", chave: chaveNova() });
        const fid = status === "finalizado" ? await seloDoPedido(acesso, rest, r) : { ok: true };
        return json({ pedido: saida(r), ...(fid.ok ? {} : { erroFidelidade: fid.erro }) });
      } catch (e) { if (!/UNIQUE/i.test(String(e && e.message))) throw e; }
    }
    return json({ erro: "Tente de novo." }, 500);
  }
  const mPedido = /^pedidos\/(\d+)$/.exec(resto);
  if (mPedido && metodo === "PATCH") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo();
    if (!b) return json({ erro: "Dados inválidos." }, 400);
    const sets = [], vals = [];
    if (b.status != null) {
      if (!STATUS.includes(b.status)) return json({ erro: "Etapa inválida." }, 400);
      sets.push("status = ?"); vals.push(b.status);
    }
    if (b.fechado != null) { sets.push("fechado = ?"); vals.push(b.fechado ? String(Date.now()) : null); }
    let itensNovos = null;
    if (Array.isArray(b.itens)) {
      const p = limparPedido(b);
      if (!p.itens.length) return json({ erro: "O pedido não tem itens." }, 400);
      itensNovos = JSON.stringify(p.itens);
      for (const k of ["cliente","mesa","telefone","modo","endereco","pagamento","troco","obs",
                       "total","consultar","taxa","km","fone","bairro","lat","lon"]) {
        sets.push(k + " = ?"); vals.push(p[k]);
      }
      sets.push("itens = ?"); vals.push(itensNovos);
    }
    if (!sets.length) return json({ erro: "Nada para mudar." }, 400);
    sets.push("atualizado = ?"); vals.push(Date.now());
    const antes = await acesso.pedidoPorId(mPedido[1]);
    if (!antes) return json({ erro: "Pedido não encontrado." }, 404);
    const r = await acesso.atualizarPedido(mPedido[1], sets, vals);
    if (!r) return json({ erro: "Pedido não encontrado." }, 404);
    if ((itensNovos != null && itensNovos !== antes.itens) ||
        (r.status === "cancelado" && antes.status !== "cancelado")) {
      await acesso.limparMarcas(r.id);
    }
    let fid = { ok: true };
    if (antes.status === "finalizado" && (r.status !== "finalizado" || (r.fone || "") !== (antes.fone || ""))) {
      fid = await estornarSelo(acesso, antes);
    }
    if (r.status === "finalizado") {
      const f = await seloDoPedido(acesso, rest, r);
      if (!f.ok) fid = f;
    }
    return json({ pedido: saida(r), ...(fid.ok ? {} : { erroFidelidade: fid.erro }) });
  }

  if (resto === "acompanhar" && metodo === "GET") {
    const c = url.searchParams.get("c") || "", k = url.searchParams.get("k") || "";
    if (!codigoValido(c) || !chaveValida(k)) return json({ erro: "Link inválido." }, 404);
    const r = await acesso.pedidoPorCodigoChave(c, k);
    if (!r) return json({ erro: "Pedido não encontrado. Confira o link." }, 404);
    const aj = await lerAjustes(acesso, rest);
    let prev = null;
    if (!["finalizado", "cancelado"].includes(r.status)) {
      const fila = r.status === "pronto" ? 0 : await acesso.filaCozinha(r.criado).catch(() => 0);
      prev = previsao(aj.operacao, fila, r.km, r.modo);
      if (r.status === "pronto") prev = { ...prev, preparoMin: 0, totalMin: prev.deslocamentoMin };
    }
    return json({
      negocio: { slug: rest.slug, nome: rest.nome },
      codigo: r.codigo, status: r.status, modo: r.modo, mesa: r.mesa || "",
      saiu: r.saiu ? Number(r.saiu) : null, cliente: String(r.cliente || "").split(" ")[0],
      itens: JSON.parse(r.itens || "[]").map((i) => ({ q: i.q, nome: i.nome, opcao: i.opcao, preco: i.preco, obs: i.obs })),
      total: r.total, consultar: !!r.consultar, taxa: r.taxa, km: r.km, pagamento: r.pagamento,
      criado: r.criado, atualizado: r.atualizado, pix: aj.pix, avaliacao: aj.avaliacao, previsao: prev,
      fidelidade: { ativo: !!aj.fidelidade.ativo, selos: aj.fidelidade.selos, premio: aj.fidelidade.premio },
      agora: Date.now()
    });
  }

  if (resto === "cozinha" && metodo === "GET") {
    const negado = exigirEquipe(); if (negado) return negado;
    const agora = Date.now();
    const linhas = await acesso.pedidosCozinha(agora - 2 * 3600e3);
    const marcados = await acesso.marcasCozinha(linhas.map((r) => r.id));
    const aj = await lerAjustes(acesso, rest);
    const pedidos = linhas.map((r) => {
      const p = saida(r);
      return { id: p.id, codigo: p.codigo, origem: p.origem, status: p.status, cliente: p.cliente,
               modo: p.modo, mesa: p.mesa || "", obs: p.obs || "", criado: p.criado, atualizado: p.atualizado,
               itens: p.itens.map((i, indice) => ({ indice, q: i.q, nome: i.nome, opcao: i.opcao || "",
                 obs: i.obs || "", pessoa: i.pessoa || "", estacao: i.estacao || "cozinha",
                 pronto: !!(marcados[p.id] && marcados[p.id][indice]) })) };
    });
    return json({ pedidos, estacoes: [...new Set(pedidos.flatMap((p) => p.itens.map((i) => i.estacao)))].sort(),
                  agora, alertaMin: aj.operacao.cozinhaAlertaMin, atrasoMin: aj.operacao.cozinhaAtrasoMin });
  }
  if (resto === "cozinha" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo();
    if (!b) return json({ erro: "Dados inválidos." }, 400);
    const pedido = await acesso.pedidoPorId(b.pedidoId);
    if (!pedido) return json({ erro: "Pedido não encontrado." }, 404);
    if (["cancelado", "finalizado"].includes(pedido.status)) {
      return json({ erro: "Pedido já encerrado." }, 409);
    }
    const itens = JSON.parse(pedido.itens || "[]");
    let indices = Array.isArray(b.indices) ? b.indices : (b.indice != null ? [b.indice] : []);
    if (b.estacao) {
      indices = itens.map((i, ix) => (i.estacao || "cozinha") === b.estacao ? ix : -1).filter((ix) => ix >= 0);
    }
    for (const ix of indices) {
      if (Number.isInteger(Number(ix)) && itens[Number(ix)]) {
        await acesso.marcarItem(pedido.id, Number(ix), !!b.pronto);
      }
    }
    const marcados = (await acesso.marcasCozinha([pedido.id]))[pedido.id] || {};
    const tudoPronto = itens.length > 0 && itens.every((_, ix) => marcados[ix]);
    let status = pedido.status;
    if (tudoPronto && status !== "pronto") {
      status = "pronto";
      await acesso.atualizarPedido(pedido.id, ["status = ?", "atualizado = ?"], [status, Date.now()]);
    } else if (!tudoPronto && status === "pronto" && !pedido.saiu) {
      status = "preparo";
      await acesso.atualizarPedido(pedido.id, ["status = ?", "atualizado = ?"], [status, Date.now()]);
    }
    return json({ ok: true, status, tudoPronto,
      itens: itens.map((i, indice) => ({ indice, pronto: !!marcados[indice] })) });
  }

  if (resto === "motoboy/acesso" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo() || {};
    let cfg = await acesso.config("motoboy-chave");
    if (!cfg || b.trocar) {
      cfg = { versao: chaveNova() };
      await acesso.gravarConfig("motoboy-chave", cfg);
    }
    return json({ token: await criarTokenMotoboy(env, rest.id, cfg.versao) });
  }
  if (resto === "motoboy" && metodo === "GET") {
    if (!doNegocio && !doMotoboy) return json({ erro: "Acesso expirado. Peça um link novo ao negócio." }, 401);
    if (doMotoboy) {
      const cfg = await acesso.config("motoboy-chave");
      if (!cfg || token.chave !== cfg.versao) return json({ erro: "Link antigo. Peça um link novo ao negócio." }, 401);
    }
    const agora = Date.now(), hoje = agora - ((agora - 3 * 3600e3) % 864e5);
    const pedidos = (await acesso.pedidosEntrega(hoje)).map((r) => {
      const p = saida(r);
      return { id: p.id, codigo: p.codigo, status: p.status, cliente: p.cliente, telefone: p.telefone,
               endereco: p.endereco, pagamento: p.pagamento, troco: p.troco, obs: p.obs, taxa: p.taxa,
               km: p.km, bairro: p.bairro || "", lat: p.lat, lon: p.lon, chave: p.chave, itens: p.itens,
               total: p.total, consultar: p.consultar, criado: p.criado, atualizado: p.atualizado, saiu: p.saiu };
    });
    const rota = rotaSugerida(pedidos, identidade(rest).entrega);
    if (rota) {
      const pos = {}; rota.paradas.forEach((x) => { pos[x.id] = x; });
      pedidos.forEach((p) => { if (pos[p.id]) { p.posicaoRota = pos[p.id].posicao; p.kmTrecho = pos[p.id].kmTrecho; p.minTrecho = pos[p.id].minTrecho; } });
    }
    return json({ pedidos, rota, agora });
  }
  const mMoto = /^motoboy\/(\d+)$/.exec(resto);
  if (mMoto && metodo === "PATCH") {
    if (!doNegocio && !doMotoboy) return json({ erro: "Acesso expirado. Peça um link novo ao negócio." }, 401);
    if (doMotoboy) {
      const cfg = await acesso.config("motoboy-chave");
      if (!cfg || token.chave !== cfg.versao) return json({ erro: "Link antigo. Peça um link novo ao negócio." }, 401);
    }
    const b = await corpo() || {};
    const ACOES = {
      saiu: { set: "saiu = ?1", onde: "status = 'pronto' AND saiu IS NULL" },
      entregue: { set: "status = 'finalizado', saiu = COALESCE(saiu, ?1)", onde: "status = 'pronto'" },
      voltar: { set: "status = 'pronto', saiu = CASE WHEN status = 'finalizado' THEN saiu ELSE NULL END",
                onde: "saiu IS NOT NULL AND (status = 'pronto' OR (status = 'finalizado' AND atualizado > ?1 - 1800000))" }
    };
    const a = ACOES[b.acao];
    if (!a) return json({ erro: "Ação inválida." }, 400);
    const r = await acesso.acaoMotoboy(mMoto[1], a.set, a.onde, Date.now());
    if (!r) return json({ erro: "Esse pedido mudou de etapa. A tela vai atualizar." }, 409);
    if (b.acao === "entregue") await seloDoPedido(acesso, rest, r);
    return json({ pedido: { id: r.id, status: r.status, saiu: r.saiu ? Number(r.saiu) : null, atualizado: r.atualizado } });
  }

  if (resto === "clientes" && metodo === "GET") {
    const negado = exigirEquipe(); if (negado) return negado;
    const fone = foneDe(url.searchParams.get("fone"));
    if (fone.length < 10) return json({ cliente: null });
    return json({ cliente: await acesso.clientePorFone(fone) });
  }
  if (resto === "relatorio" && metodo === "GET") {
    const negado = exigirEquipe(); if (negado) return negado;
    const de = Number(url.searchParams.get("de")), ate = Number(url.searchParams.get("ate"));
    if (!de || !ate || ate <= de || ate - de > 400 * 864e5) return json({ erro: "Período inválido." }, 400);
    const pedidos = (await acesso.relatorio(de, ate)).map((r) => ({
      ...r, itens: JSON.parse(r.itens || "[]"), consultar: !!r.consultar, saiu: r.saiu ? Number(r.saiu) : null
    }));
    return json({ pedidos });
  }
  if (resto === "zerar" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo() || {};
    if (b.confirma !== "ZERAR") return json({ erro: "Digite ZERAR para confirmar." }, 400);
    return json({ ok: true, apagados: await acesso.zerarPedidos() });
  }

  // ---------- fidelidade ----------
  if (resto === "fidelidade/entrar" && metodo === "POST") {
    const b = await corpo() || {};
    const aj = await lerAjustes(acesso, rest);
    if (!aj.fidelidade.ativo) return json({ erro: "O cartão fidelidade ainda não está ativo neste negócio." }, 503);
    const fone = foneDe(b.telefone);
    if (fone.length < 10) return json({ erro: "Informe um telefone com DDD." }, 400);
    let cliente = await acesso.clienteFidelidadePorFone(fone);
    if (!cliente) {
      cliente = await acesso.criarClienteFidelidade({
        codigo: codigoNovo(), chave: chaveNova(), nome: txt(b.nome, 60),
        telefone: txt(b.telefone, 20), fone, agora: Date.now()
      });
    } else if (b.nome && b.nome !== cliente.nome) {
      await acesso.atualizarClienteFidelidade(cliente.id, txt(b.nome, 60), txt(b.telefone, 20));
      cliente = await acesso.clienteFidelidadePorFone(fone);
    }
    return json({ codigo: cliente.codigo, chave: cliente.chave, cartao: await cartaoSaida(acesso, aj, cliente) });
  }
  if (resto === "fidelidade/cartao" && metodo === "GET") {
    const cliente = await acesso.clienteFidelidadePorCodigo(
      url.searchParams.get("c") || "", url.searchParams.get("k") || "");
    if (!cliente) return json({ erro: "Cartão não encontrado." }, 404);
    const aj = await lerAjustes(acesso, rest);
    return json({ cartao: await cartaoSaida(acesso, aj, cliente),
                  negocio: { slug: rest.slug, nome: rest.nome } });
  }
  if (resto === "fidelidade/wallet" && metodo === "POST") {
    // Google Wallet multi-cliente é a Fase 5 (emissor único a validar).
    return json({ erro: "Google Wallet ainda não está disponível neste negócio. Use o cartão web." }, 501);
  }
  if (resto === "fidelidade/painel" && metodo === "GET") {
    const negado = exigirEquipe(); if (negado) return negado;
    const clientes = await acesso.listarClientesFidelidade(url.searchParams.get("q") || "");
    return json({ clientes: clientes.map((c) => ({
      codigo: c.codigo, nome: c.nome, telefone: c.telefone, selos: Math.max(0, c.selos), criado: c.criado
    })), wallet: { configurado: false, clientes: 0, pendentes: 0 } });
  }
  if (resto === "fidelidade/painel" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo() || {};
    if (b.acao === "reemitir") {
      const chave = chaveNova();
      const r = await acesso.reemitirChaveFidelidade(txt(b.q, 20), chave);
      if (!r) return json({ erro: "Cliente não encontrado." }, 404);
      return json({ ok: true, codigo: r.codigo, chave, caminho: "/" + rest.slug + "/fidelidade/#" + r.codigo + "." + chave });
    }
    if (b.acao === "reprocessar-wallet") return json({ ok: true, reprocessados: 0 });
    return json({ erro: "Ação inválida." }, 400);
  }
  if (resto === "fidelidade/ajuste" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo() || {};
    const cliente = await acesso.clienteFidelidadePorFone(foneDe(b.telefone)) ||
      (await acesso.listarClientesFidelidade(txt(b.q || b.codigo, 30)))[0];
    if (!cliente) return json({ erro: "Cliente não encontrado." }, 404);
    const qtd = Math.max(-50, Math.min(50, Math.round(Number(b.quantidade) || 0)));
    if (!qtd) return json({ erro: "Informe a quantidade de selos." }, 400);
    await acesso.lancarSelo(cliente.id, null, "ajuste", qtd, txt(b.motivo, 120) || "Ajuste manual no painel");
    const aj = await lerAjustes(acesso, rest);
    if (qtd > 0) await talvezPremio(acesso, aj, cliente);
    return json({ ok: true, selos: Math.max(0, await acesso.saldoSelos(cliente.id)) });
  }
  if (resto === "fidelidade/resgatar" && metodo === "POST") {
    const negado = exigirEquipe(); if (negado) return negado;
    const b = await corpo() || {};
    const premio = await acesso.premioPorCodigo(txt(b.q || b.codigo, 20));
    if (!premio) return json({ erro: "Prêmio não encontrado." }, 404);
    if (premio.status !== "disponivel") return json({ erro: "Este prêmio já foi resgatado." }, 409);
    const r = await acesso.resgatarPremio(premio.id);
    if (!r) return json({ erro: "Este prêmio já foi resgatado." }, 409);
    return json({ ok: true, premio: r.premio });
  }

  return json({ erro: "Rota não encontrada." }, 404);
}

// Frete por distância (OpenStreetMap), com a loja DESTE negócio como origem.
async function calcularFrete(id, endereco, cepBruto) {
  endereco = String(endereco || "").trim().slice(0, 200);
  const cep = String(cepBruto || "").replace(/\D/g, "");
  if (endereco.length < 4 && cep.length !== 8) return { erro: "Informe o endereço." };
  const UA = { "User-Agent": "sistema-negocios/1.0 (entregas)", "Accept-Language": "pt-BR" };
  let rua = endereco, bairro = "";
  if (cep.length === 8) {
    try {
      const r = await fetch("https://viacep.com.br/ws/" + cep + "/json/", { headers: UA });
      const j = await r.json();
      if (j && !j.erro) { rua = (j.logradouro || rua) + " " + (endereco.match(/\d{1,5}/)?.[0] || ""); bairro = j.bairro || ""; }
    } catch {}
  }
  const u = "https://nominatim.openstreetmap.org/search?" + new URLSearchParams({
    q: rua + ", " + id.cidade + ", Brasil", format: "jsonv2", limit: "1",
    countrycodes: "br", addressdetails: "1",
    viewbox: `${id.entrega.lon - .35},${id.entrega.lat + .3},${id.entrega.lon + .35},${id.entrega.lat - .3}`
  });
  const r = await fetch(u, { headers: UA });
  if (!r.ok) throw new Error("mapa indisponível");
  const j = await r.json();
  if (!j[0]) return { erro: "Não encontrei esse endereço no mapa." };
  const dest = { lat: Number(j[0].lat), lon: Number(j[0].lon) };
  let km = null;
  for (const base of ["https://router.project-osrm.org/route/v1/driving/", "https://routing.openstreetmap.de/routed-car/route/v1/driving/"]) {
    try {
      const rr = await fetch(base + `${id.entrega.lon},${id.entrega.lat};${dest.lon},${dest.lat}?overview=false`, { headers: UA });
      const jj = await rr.json();
      if (jj.code === "Ok" && jj.routes && jj.routes[0]) { km = jj.routes[0].distance / 1000; break; }
    } catch {}
  }
  if (km == null) {
    const rad = Math.PI / 180, dLat = (dest.lat - id.entrega.lat) * rad, dLon = (dest.lon - id.entrega.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(id.entrega.lat * rad) * Math.cos(dest.lat * rad) * Math.sin(dLon / 2) ** 2;
    km = 12742 * Math.asin(Math.sqrt(h)) * 1.3;
  }
  km = Math.round(km * 10) / 10;
  return { km, taxa: taxaPorKm(id.entrega.taxa, km), lat: dest.lat, lon: dest.lon,
           bairro: bairro || (j[0].address && (j[0].address.suburb || j[0].address.neighbourhood)) || "",
           local: j[0].display_name || "" };
}

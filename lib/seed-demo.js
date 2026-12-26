// Seed de DEMONSTRAÇÃO: administrador + dois negócios fictícios.
// Nenhum dado real do Tia Moça/Sabor de Família entra aqui (migração é a
// Fase 4, com o Isaque junto). Senhas abaixo são só para teste local.
import { prepararBanco, Acesso, Administracao } from "./banco.js";
import { hashSenha } from "./auth.js";
import { CORES_PADRAO } from "./app.js";

export const DEMO = {
  admin: { email: "admin@demo.local", senha: "admin123", nome: "Administrador (demo)" },
  negocios: [
    { slug: "lanchonete-demo", nome: "Lanchonete Demo", donoEmail: "dono@lanchonete-demo.local", donoSenha: "demo1234",
      whatsapp: "5511900000001", telefoneExibicao: "(11) 90000-0001",
      cores: { ...CORES_PADRAO, brasa: "#c96a1b", marrom: "#3a2410" } },
    { slug: "pizzaria-demo", nome: "Pizzaria Demo", donoEmail: "dono@pizzaria-demo.local", donoSenha: "demo1234",
      whatsapp: "5511900000002", telefoneExibicao: "(11) 90000-0002",
      cores: { ...CORES_PADRAO, brasa: "#1f7a4d", brasaEsc: "#145c39", marrom: "#17301f" } }
  ]
};

export async function semearDemo(env) {
  const db = await prepararBanco(env);
  const adm = new Administracao(db);
  if (!(await adm.usuarioPorEmail(DEMO.admin.email))) {
    await adm.criarUsuario(null, DEMO.admin.nome, DEMO.admin.email,
      await hashSenha(DEMO.admin.senha), "admin");
  }
  for (const d of DEMO.negocios) {
    if (await adm.negocioPorSlug(d.slug)) continue;
    const rest = await adm.criarNegocio({
      slug: d.slug, nome: d.nome, nomeCurto: d.nome, cidade: "São Paulo",
      endereco: ["Rua de Demonstração, 100", "São Paulo – SP"],
      whatsapp: d.whatsapp, telefoneExibicao: d.telefoneExibicao, instagram: "",
      logo: "", hero: "", heroAlt: d.nome, cores: d.cores,
      horario: { fuso: "America/Sao_Paulo", dias: [1,2,3,4,5,6], abreMin: 570, fechaMin: 1320, fechaTexto: "22:00" },
      entrega: { lat: -23.5505, lon: -46.6333, raioKmPadrao: 7.2, taxa: { base: 5, kmBase: 3, porKm: 2 } },
      padroes: { pix: { chave: "pix-demo@exemplo.invalid", nome: d.nome, cidade: "Sao Paulo", exemplo: true }, avaliacao: "" },
      wallet: { issuerName: d.nome, programName: d.nome, logoAlt: "Logo de " + d.nome, prefixoCodigo: "SR:" },
      plano: "demo"
    });
    await adm.criarUsuario(rest.id, "Dono " + d.nome, d.donoEmail, await hashSenha(d.donoSenha), "dono");
    const acesso = new Acesso(db, rest.id);
    await acesso.gravarConfig("cardapio", { categorias: [
      { nome: "Lanches", itens: [
        { nome: "X-Demo", descricao: "Item de demonstração", preco: 22, estacao: "chapa" },
        { nome: "Fritas demo", descricao: "", preco: 14, estacao: "fritura" } ] },
      { nome: "Bebidas", itens: [
        { nome: "Refrigerante lata", descricao: "", preco: 6, estacao: "bebidas" } ] }
    ] });
    await acesso.gravarConfig("motoboy-chave", { versao: "demo" + rest.id + "chave" });
  }
  return DEMO;
}

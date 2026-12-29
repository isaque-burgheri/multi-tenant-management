// Gera o _worker.js de publicação (modo avançado do Cloudflare Pages):
// junta lib/banco.js + lib/auth.js + lib/app.js (sem imports/exports) e
// acrescenta o roteador de telas por slug, igual ao servidor local.
// Uso: node scripts/build-worker.mjs [saida]   (padrão: _worker.js na raiz)
// O arquivo gerado NÃO vai para o Git (está no .gitignore via _worker.js? não:
// confira antes de commitar — ele é artefato de deploy, não fonte).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const saida = process.argv[2] || join(raiz, "_worker.js");

const limpa = (p) => readFileSync(join(raiz, p), "utf8")
  .replace(/^import .*$/gm, "")
  .replace(/^export (?=(async function|function|class|const))/gm, "");

const roteador = `
const TELAS = ["painel", "cozinha", "garcom", "motoboy", "fidelidade", "pedido"];
async function ativo(env, url, caminho) {
  const u = new URL(url); u.pathname = caminho;
  try {
    return await env.ASSETS.fetch(new Request(u, { method: "GET" }));
  } catch (e) {
    // Asset ausente no deployment faz o ASSETS.fetch lançar; sem este
    // tratamento (e sem await nas chamadas) virava Error 1101 em produção.
    return new Response("Página não encontrada.", { status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const partes = url.pathname.split("/").filter(Boolean);
    try {
      if (partes[0] === "api") return await atenderApi(request, env);
      if (partes.length === 0) return await ativo(env, url, "/inicio.html");
      if (partes[0] === "admin")
        return await ativo(env, url, partes.length === 1 ? "/admin/index.html" : "/admin/" + partes.slice(1).join("/"));
      if (partes.length === 1 && /\\.[a-z]+$/i.test(partes[0])) return await ativo(env, url, "/" + partes[0]);
      if (partes[0] === "media" || partes[0] === "vendor") return await ativo(env, url, url.pathname);
      // Link antigo sem slug (/motoboy/#acesso=..., /pedido/#CODIGO.chave,
      // /painel/, /fidelidade/#...): serve a tela certa; o loja.js resolve
      // o negócio (token/código/login guardado) e redireciona para
      // /<slug>/<tela>/. Nunca cair na home genérica "NEGÓCIO".
      if (TELAS.includes(partes[0]) && partes.length === 1) {
        if (!url.pathname.endsWith("/"))
          return Response.redirect(url.origin + url.pathname + "/", 308);
        return await ativo(env, url, "/" + partes[0] + "/index.html");
      }
      if (TELAS.includes(partes[0]) && partes.length >= 2)
        return await ativo(env, url, "/" + partes[0] + "/" + partes.slice(1).join("/"));
      if (partes.length >= 2 && TELAS.includes(partes[1])) {
        // Sem barra final, os scripts relativos da tela (painel.js etc.)
        // resolveriam para /<slug>/painel.js e quebrariam: redireciona.
        if (partes.length === 2 && !url.pathname.endsWith("/"))
          return Response.redirect(url.origin + url.pathname + "/", 308);
        return await ativo(env, url, partes.length === 2
          ? "/" + partes[1] + "/index.html"
          : "/" + partes[1] + "/" + partes.slice(2).join("/"));
      }
      if (partes.length === 1) {
        if (!url.pathname.endsWith("/"))
          return Response.redirect(url.origin + url.pathname + "/", 308);
        return await ativo(env, url, "/index.html");
      }
      return await ativo(env, url, "/" + partes.slice(1).join("/"));
    } catch (e) {
      return new Response(JSON.stringify({ erro: "Erro interno. Tente de novo." }),
        { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" } });
    }
  }
};
`;

const worker = [limpa("lib/banco.js"), limpa("lib/auth.js"), limpa("lib/app.js"), roteador].join("\n");
writeFileSync(saida, worker);
console.log("Gerado:", saida, "(" + worker.length + " bytes)");

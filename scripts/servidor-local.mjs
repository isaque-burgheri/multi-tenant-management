// Servidor local de desenvolvimento/teste (sem Cloudflare, sem deploy).
// Uso: node scripts/servidor-local.mjs [porta]
// Banco em arquivo local (dados-locais.sqlite, fora do Git) + seed demo.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { bancoLocal } from "./banco-local.mjs";
import { atenderApi } from "../lib/app.js";
import { semearDemo, DEMO } from "../lib/seed-demo.js";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const site = join(raiz, "site");
const porta = Number(process.argv[2]) || 8788;
const env = { BANCO: bancoLocal(join(raiz, "dados-locais.sqlite")), AMBIENTE: "desenvolvimento" };
await semearDemo(env);

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
const TELAS = ["painel", "cozinha", "garcom", "motoboy", "fidelidade", "pedido"];

async function arquivo(caminho) {
  try {
    const dados = await readFile(join(site, caminho));
    return new Response(dados, { headers: { "Content-Type": TIPOS[extname(caminho)] || "application/octet-stream" } });
  } catch { return null; }
}

const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const partes = url.pathname.split("/").filter(Boolean);
    let resposta = null;
    if (partes[0] === "api") {
      const corpo = ["GET", "HEAD"].includes(req.method) ? undefined
        : Buffer.concat(await Array.fromAsync(req));
      resposta = await atenderApi(new Request(url, {
        method: req.method, headers: req.headers, body: corpo && corpo.length ? corpo : undefined
      }), env);
    } else if (partes.length === 0) {
      resposta = await arquivo("inicio.html");
    } else if (partes[0] === "admin") {
      resposta = await arquivo(partes.length === 1 ? "admin/index.html" : join("admin", ...partes.slice(1)));
    } else if (partes.length === 1 && /\.[a-z]+$/i.test(partes[0])) {
      resposta = await arquivo(partes[0]); // loja.js, pix.js etc.
    } else if (TELAS.includes(partes[0])) {
      // Link antigo sem slug (/motoboy/#acesso=..., /pedido/#..., /painel/):
      // serve a tela; loja.js resolve o negócio e redireciona.
      resposta = await arquivo(partes.length === 1 ? join(partes[0], "index.html")
                                                   : join(partes[0], ...partes.slice(1)));
    } else if (partes.length >= 2 && TELAS.includes(partes[1])) {
      // /<slug>/painel -> site/painel/index.html ; /<slug>/painel/painel.js -> idem
      resposta = await arquivo(partes.length === 2 ? join(partes[1], "index.html")
                                                   : join(partes[1], ...partes.slice(2)));
    } else if (partes.length === 1) {
      resposta = await arquivo("index.html"); // /<slug>/ é a home do negócio
    } else {
      resposta = await arquivo(normalize(join(...partes.slice(1))));
    }
    if (!resposta) resposta = new Response("Não encontrado", { status: 404 });
    res.writeHead(resposta.status, Object.fromEntries(resposta.headers));
    res.end(Buffer.from(await resposta.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Erro interno: " + e.message);
  }
});
servidor.listen(porta, () => {
  console.log("Sistema multi-cliente (local) em http://localhost:" + porta);
  console.log("  Admin:      http://localhost:" + porta + "/admin  (" + DEMO.admin.email + " / " + DEMO.admin.senha + ")");
  for (const r of DEMO.negocios) {
    console.log("  " + r.nome + ": http://localhost:" + porta + "/" + r.slug + "/  (dono: " + r.donoEmail + " / " + r.donoSenha + ")");
  }
});

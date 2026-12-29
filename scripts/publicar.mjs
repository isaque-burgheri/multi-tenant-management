// Publicação agrupada no Cloudflare Pages via conector (upload direto).
// Uso: node scripts/publicar.mjs
// 1) manifesto de site/ com hashes sha256[:32]
// 2) check-missing -> upload só dos assets novos/alterados
// 3) upsert-hashes + deployment branch main com _worker.js como campo
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const raiz = new URL("..", import.meta.url).pathname;
const manifest = {};
(function andar(dir) {
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) andar(p);
    else manifest["/" + relative(join(raiz, "site"), p)] =
      createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 32);
  }
})(join(raiz, "site"));

function executar(code) {
  const out = execFileSync("/opt/hatch/bin/cloudflare",
    ["execute", "--arguments-json", JSON.stringify({ code })],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const j = JSON.parse(out);
  return JSON.parse(j.content[0].text);
}
const cabeca = `
  const tok = await cloudflare.request({method:'GET', path:\`/accounts/\${accountId}/pages/projects/multi-tenant-management/upload-token\`});
  const jwt = tok.result.jwt;
  const chamar = async (rota, corpo) => {
    const r = await fetch('https://api.cloudflare.com/client/v4/pages/assets/' + rota,
      {method:'POST', headers:{'Authorization':'Bearer '+jwt,'Content-Type':'application/json'},
       body: JSON.stringify(corpo)});
    return {status:r.status, body: await r.text()};
  };`;

const faltando = executar(`async () => { ${cabeca}
  return chamar('check-missing', {hashes: ${JSON.stringify(Object.values(manifest))}});
}`);
const hashesFaltando = JSON.parse(faltando.body).result || [];
console.log("assets no manifesto:", Object.keys(manifest).length, "| faltando:", hashesFaltando.length);

const porHash = Object.fromEntries(Object.entries(manifest).map(([k, v]) => [v, k]));
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".webp": "image/webp", ".mp4": "video/mp4", ".png": "image/png", ".svg": "image/svg+xml" };
const BANCO_ID = "cde66360-a593-4c02-933a-869e43246def";
function d1(sql, params) {
  return executar(`async () => {
    const r = await cloudflare.request({method:'POST',
      path:\`/accounts/\${accountId}/d1/database/${BANCO_ID}/query\`,
      body:{sql:${JSON.stringify("SQL")}, params:${JSON.stringify("PARAMS")}}});
    return {ok:true};
  }`.replace(JSON.stringify("SQL"), JSON.stringify(sql))
     .replace(JSON.stringify("PARAMS"), JSON.stringify(params || [])));
}
for (const h of hashesFaltando) {
  const rel = porHash[h];
  const dados = readFileSync(join(raiz, "site" + rel));
  const ext = rel.slice(rel.lastIndexOf("."));
  const ct = tipos[ext] || "text/plain";
  const b64 = dados.toString("base64");
  if (b64.length < 60000) {
    const payload = [{ key: h, value: b64, metadata: { contentType: ct }, base64: true }];
    const r = executar(`async () => { ${cabeca}
      return chamar('upload', ${JSON.stringify(payload)});
    }`);
    console.log("upload", rel, dados.length, r.status);
    if (r.status !== 200) throw new Error("upload falhou " + rel);
    continue;
  }
  // Arquivo grande: pedaços numa tabela temporária do D1, montados no
  // execute (o argumento da CLI tem limite de tamanho).
  d1("CREATE TABLE IF NOT EXISTS upload_pedacos (hash TEXT, ordem INTEGER, dados TEXT)");
  d1("DELETE FROM upload_pedacos WHERE hash = ?", [h]);
  const TAM = 50000;
  for (let i = 0; i * TAM < b64.length; i++)
    d1("INSERT INTO upload_pedacos (hash, ordem, dados) VALUES (?, ?, ?)",
       [h, i, b64.slice(i * TAM, (i + 1) * TAM)]);
  const r = executar(`async () => { ${cabeca}
    const q = await cloudflare.request({method:'POST',
      path:\`/accounts/\${accountId}/d1/database/${BANCO_ID}/query\`,
      body:{sql:"SELECT dados FROM upload_pedacos WHERE hash = ? ORDER BY ordem", params:["${h}"]}});
    const valor = q.result[0].results.map((x) => x.dados).join("");
    return chamar('upload', [{key:"${h}", value:valor, metadata:{contentType:"${ct}"}, base64:true}]);
  }`);
  console.log("upload (pedaços)", rel, dados.length, r.status);
  if (r.status !== 200) throw new Error("upload falhou " + rel + " " + String(r.body).slice(0,200));
  d1("DELETE FROM upload_pedacos WHERE hash = ?", [h]);
}
try { d1("DROP TABLE IF EXISTS upload_pedacos"); } catch (e) {}
const upsert = executar(`async () => { ${cabeca}
  return chamar('upsert-hashes', {hashes: ${JSON.stringify(Object.values(manifest))}});
}`);
console.log("upsert-hashes", upsert.status);

// Deployment: manifest + branch main + _worker.js como campo do formulário.
const worker = readFileSync(join(raiz, "_worker.js"), "utf8");
const deploy = executar(`async () => {
  const form = new FormData();
  form.append('manifest', ${JSON.stringify(JSON.stringify(manifest))});
  form.append('branch', 'main');
  form.append('_worker.js', new Blob([${JSON.stringify(worker)}], {type:'application/javascript'}), '_worker.js');
  const r = await cloudflare.request({method:'POST',
    path:\`/accounts/\${accountId}/pages/projects/multi-tenant-management/deployments\`, body: form});
  return {id: r.result.id, url: r.result.url, stage: r.result.latest_stage};
}`);
console.log("deployment", JSON.stringify(deploy));

#!/usr/bin/env node
// Backup do D1 multi-tenant-management: exporta o banco de produção para um
// arquivo .sql local datado, com checksum SHA-256 ao lado.
//
// Uso:
//   node scripts/backup-d1.mjs --dry-run          (só mostra o comando)
//   node scripts/backup-d1.mjs                    (exporta de verdade)
//   node scripts/backup-d1.mjs --saida-dir D:/backups --manter 30
//   node scripts/backup-d1.mjs --local            (banco local de dev, p/ teste)
//
// Pré-requisitos: wrangler logado na conta certa (`npx wrangler whoami`)
// e o D1 já criado. O export BLOQUEIA outras consultas ao banco enquanto
// roda — em banco pequeno são segundos; prefira horário de pouco movimento.
// O arquivo contém dados pessoais de clientes: guarde fora do Git, em pasta
// privada (ideal: criptografada / nuvem privada), nunca em repositório.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const tem = (f) => args.includes(f);
const valor = (f, padrao) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? args[i + 1] : padrao;
};
if (tem("--help") || tem("-h")) {
  console.log("Uso: node scripts/backup-d1.mjs [--dry-run] [--local] [--database NOME] [--saida-dir PASTA] [--manter N]");
  process.exit(0);
}

const dryRun = tem("--dry-run");
const local = tem("--local");
const banco = valor("--database", "multi-tenant-management");
const manter = Math.max(1, Number(valor("--manter", "30")) || 30);
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const saidaDir = resolve(valor("--saida-dir", join(raiz, "backups")));

// Data/hora no fuso de São Paulo: multi-tenant-management-2026-12-26_1640.sql
const agora = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false
}).format(new Date()).replace(" ", "_").replace(":", "");
const arquivo = join(saidaDir, `${banco}-${agora}${local ? "-local" : ""}.sql`);

// Wrangler local do projeto se existir; senão npx (no Windows, npx.cmd —
// o PowerShell bloqueia npx.ps1 nesta máquina).
const wranglerLocal = join(raiz, "node_modules", ".bin",
  process.platform === "win32" ? "wrangler.cmd" : "wrangler");
const comando = existsSync(wranglerLocal)
  ? wranglerLocal
  : (process.platform === "win32" ? "npx.cmd" : "npx");
const cmdArgs = [
  ...(comando.endsWith("npx") || comando.endsWith("npx.cmd") ? ["wrangler"] : []),
  "d1", "export", banco,
  local ? "--local" : "--remote",
  `--output=${arquivo}`
];

console.log(`Banco:   ${banco} (${local ? "LOCAL de desenvolvimento" : "PRODUÇÃO --remote"})`);
console.log(`Arquivo: ${arquivo}`);
console.log(`Comando: ${comando} ${cmdArgs.join(" ")}`);

if (dryRun) {
  console.log("\n--dry-run: nada foi executado, nenhum arquivo criado.");
  process.exit(0);
}
if (existsSync(arquivo)) {
  console.error(`\nJá existe ${arquivo} — espere um minuto ou apague o arquivo. Nada sobrescrito.`);
  process.exit(1);
}

mkdirSync(saidaDir, { recursive: true });
const r = spawnSync(comando, cmdArgs, { cwd: raiz, stdio: "inherit", shell: process.platform === "win32" });
if (r.status !== 0) {
  console.error("\nExport falhou. Confira: wrangler logado? D1 criado? nome certo?");
  process.exit(r.status || 1);
}

// Verificação mínima: arquivo existe, não está vazio e parece um dump SQL.
const conteudo = readFileSync(arquivo);
const texto = conteudo.toString("utf8", 0, Math.min(conteudo.length, 200000));
if (!conteudo.length || !/CREATE TABLE/i.test(texto)) {
  console.error("\nArquivo gerado não parece um backup válido (vazio ou sem CREATE TABLE). NÃO confie nele.");
  process.exit(1);
}
const sha = createHash("sha256").update(conteudo).digest("hex");
writeFileSync(arquivo + ".sha256", `${sha}  ${arquivo.split(/[\\/]/).pop()}\n`);
console.log(`\nBackup ok: ${(conteudo.length / 1024).toFixed(1)} KB`);
console.log(`SHA-256:   ${sha} (gravado em ${arquivo}.sha256)`);

// Retenção: mantém os N backups mais novos deste banco nesta pasta.
const padrao = new RegExp(`^${banco.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d{4}-\\d{2}-\\d{2}_\\d{4}(-local)?\\.sql$`);
const antigos = readdirSync(saidaDir)
  .filter((n) => padrao.test(n))
  .map((n) => ({ n, t: statSync(join(saidaDir, n)).mtimeMs }))
  .sort((a, b) => b.t - a.t)
  .slice(manter);
for (const { n } of antigos) {
  unlinkSync(join(saidaDir, n));
  if (existsSync(join(saidaDir, n + ".sha256"))) unlinkSync(join(saidaDir, n + ".sha256"));
  console.log(`Retenção (${manter}): apagado ${n}`);
}
console.log("\nGuarde uma cópia fora desta máquina (nuvem privada) — backup só no mesmo PC não protege de perder o PC.");

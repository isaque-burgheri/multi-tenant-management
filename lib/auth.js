// ============================================================================
// AUTENTICAÇÃO MULTI-CLIENTE
//
// - Senha guardada com hash PBKDF2 (nunca em texto puro).
// - Token assinado (HMAC) carregando QUEM é e DE QUAL negócio:
//   { uid, nid, papel, exp }. É o token — não a URL — que manda no acesso.
//   Trocar o slug no endereço não abre dado de outro negócio.
// - Motoboy: link próprio por negócio, com versão de chave revogável.
// - Segredo de assinatura: variável SEGREDO_TOKEN do Cloudflare. Em
//   desenvolvimento local, um valor de teste é usado (nunca em produção).
// ============================================================================

const enc = new TextEncoder();

function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function deB64url(texto) {
  const s = atob(String(texto).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}
function igualSeguro(a, b) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

export async function hashSenha(senha) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const chave = await crypto.subtle.importKey("raw", enc.encode(String(senha)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: sal, iterations: 100000, hash: "SHA-256" }, chave, 256);
  return "pbkdf2$100000$" + b64url(sal) + "$" + b64url(bits);
}

export async function conferirSenha(senha, guardado) {
  const partes = String(guardado || "").split("$");
  if (partes.length !== 4 || partes[0] !== "pbkdf2") return false;
  const chave = await crypto.subtle.importKey("raw", enc.encode(String(senha)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: deB64url(partes[2]), iterations: Number(partes[1]) || 100000, hash: "SHA-256" }, chave, 256);
  return igualSeguro(b64url(bits), partes[3]);
}

function segredo(env) {
  if (env.SEGREDO_TOKEN) return env.SEGREDO_TOKEN;
  if (env.AMBIENTE === "producao") throw new Error("SEGREDO_TOKEN não configurado.");
  return "segredo-so-para-desenvolvimento-local";
}

async function assinar(texto, env) {
  const chave = await crypto.subtle.importKey("raw", enc.encode(segredo(env)),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", chave, enc.encode(texto)));
}

// dados: { uid, nid, papel } — nid null só para o administrador do produto.
export async function criarToken(env, dados, dias = 30) {
  const corpo = { ...dados, exp: Date.now() + dias * 24 * 3600 * 1000 };
  const texto = b64url(enc.encode(JSON.stringify(corpo)));
  return texto + "." + await assinar(texto, env);
}

export async function lerToken(request, env) {
  const bruto = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const [texto, sig] = bruto.split(".");
  if (!texto || !sig) return null;
  if (!igualSeguro(sig, await assinar(texto, env))) return null;
  try {
    const corpo = JSON.parse(new TextDecoder().decode(deB64url(texto)));
    if (!corpo.exp || corpo.exp < Date.now()) return null;
    return corpo;
  } catch { return null; }
}

// Token de motoboy: papel "motoboy", nid do negócio e versão da chave.
// Trocar a chave no cadastro invalida todos os links já enviados.
export async function criarTokenMotoboy(env, negocioId, versaoChave) {
  return criarToken(env, { uid: 0, nid: negocioId, papel: "motoboy", chave: versaoChave }, 180);
}

export function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

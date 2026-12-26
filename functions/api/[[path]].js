// Adaptador Cloudflare Pages: toda a API mora em lib/app.js (testável local).
import { atenderApi } from "../../lib/app.js";

export async function onRequest({ request, env }) {
  try {
    return await atenderApi(request, env);
  } catch (e) {
    return new Response(JSON.stringify({ erro: "Erro interno. Tente de novo." }),
      { status: 500, headers: { "Content-Type": "application/json; charset=utf-8" } });
  }
}

// ============================================================================
// MÃO INTERATIVA — só categoria manicure (carregado pelo loja.js).
// Mão em SVG próprio desenhado em código, sem asset de terceiros: a cliente
// escolhe cor, estilo e formato, toca numa unha para pintar só ela, ou gira
// a slot machine de brincadeira. A escolha vai junto no WhatsApp.
// ============================================================================
(function () {
  if (!window.LOJA || LOJA.categoria !== "manicure") return;
  var hero = document.querySelector(".hero");
  if (!hero || document.getElementById("mao-interativa")) return;

  var CORES = [
    { nome: "Vermelho clássico", hex: "#c1272d", claro: "#e85d5d" },
    { nome: "Nude", hex: "#d9a184", claro: "#eec9b2" },
    { nome: "Rosa bebê", hex: "#f2a7bb", claro: "#fbd3dd" },
    { nome: "Preto", hex: "#232323", claro: "#555555" },
    { nome: "Branco", hex: "#f7f2ea", claro: "#ffffff" },
    { nome: "Vinho", hex: "#6e1423", claro: "#9b2c3f" },
    { nome: "Azul", hex: "#2456a6", claro: "#5b84c4" },
    { nome: "Verde", hex: "#1e7a4f", claro: "#43a873" },
    { nome: "Dourado glitter", hex: "#c9971c", claro: "#eed27a" },
    { nome: "Lilás", hex: "#9a7bc8", claro: "#c3aee0" }
  ];
  var ESTILOS = [
    { id: "lisa", nome: "Lisa" },
    { id: "francesinha", nome: "Francesinha" },
    { id: "glitter", nome: "Glitter" },
    { id: "degrade", nome: "Degradê" },
    { id: "filha-unica", nome: "Filha única" },
    { id: "bolinhas", nome: "Bolinhas" },
    { id: "coracao", nome: "Coração" }
  ];
  var FORMATOS = [
    { id: "redonda", nome: "Redonda" },
    { id: "quadrada", nome: "Quadrada" },
    { id: "amendoada", nome: "Amendoada" }
  ];
  var DEDOS = ["polegar", "indicador", "médio", "anelar", "mindinho"];
  var estado = { cor: 0, estilo: "lisa", formato: "amendoada", excecoes: {}, selecionada: null };
  var reduzMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- CSS ----------
  var css = document.createElement("style");
  css.textContent = [
    ".mao-sec{background:linear-gradient(180deg,var(--creme,#faeff3),var(--papel,#fdf8fa));color:var(--marrom,#33222b);padding:clamp(56px,9vw,110px) 0}",
    ".mao-sec .kicker{color:var(--brasa-esc,#9c4662)}",
    ".mao-sec h2{font-family:var(--display,Impact,sans-serif);font-weight:400;text-transform:uppercase;font-size:clamp(2.2rem,5.4vw,4.2rem);line-height:.95;max-width:16ch}",
    ".mao-sec .intro{margin-top:12px;max-width:560px;color:var(--texto2,#6e5560);font-size:1.05rem}",
    ".mao-grade{display:grid;grid-template-columns:minmax(280px,430px) 1fr;gap:clamp(22px,4vw,54px);margin-top:40px;align-items:start}",
    ".mao-palco{background:radial-gradient(120% 90% at 50% 0%,#fff 0%,#fdeef3 55%,#f8dbe5 100%);border:1px solid var(--borda,#ecd3dc);border-radius:28px;padding:18px 10px 6px;box-shadow:0 24px 50px -30px rgba(51,34,43,.45)}",
    ".mao-palco svg{width:100%;height:auto;display:block}",
    ".mao-dica{text-align:center;font-size:.9rem;color:var(--texto2,#6e5560);padding:4px 14px 14px}",
    ".unha{cursor:pointer;transition:filter .2s}",
    ".unha:hover,.unha:focus-visible{filter:brightness(1.12) drop-shadow(0 0 6px rgba(194,94,126,.8));outline:none}",
    ".unha.selecionada{filter:drop-shadow(0 0 7px rgba(156,70,98,.95))}",
    ".mao-grupo{margin-bottom:24px}",
    ".mao-grupo h3{font-size:.92rem;letter-spacing:.1em;text-transform:uppercase;margin-bottom:12px}",
    ".mao-cores{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:10px}",
    ".mao-cor{display:flex;flex-direction:column;align-items:center;gap:7px;background:#fff;border:2px solid var(--borda,#ecd3dc);border-radius:16px;padding:12px 6px 10px;cursor:pointer;font-size:.8rem;font-weight:600;line-height:1.2;text-align:center}",
    ".mao-cor i{width:34px;height:34px;border-radius:50% 50% 50% 50%/62% 62% 38% 38%;border:2px solid rgba(51,34,43,.18);box-shadow:inset -5px -7px 0 rgba(0,0,0,.12),inset 4px 6px 0 rgba(255,255,255,.35)}",
    ".mao-cor[aria-pressed=true]{border-color:var(--brasa,#c25e7e);box-shadow:inset 0 0 0 1px var(--brasa,#c25e7e)}",
    ".mao-chips{display:flex;flex-wrap:wrap;gap:8px}",
    ".mao-chip{border:2px solid var(--borda,#ecd3dc);background:#fff;border-radius:30px;padding:9px 16px;font-weight:600;cursor:pointer}",
    ".mao-chip[aria-pressed=true]{background:var(--marrom,#33222b);color:var(--creme,#faeff3);border-color:var(--marrom,#33222b)}",
    ".mao-slot{display:flex;flex-wrap:wrap;gap:12px;align-items:center;background:#fff;border:2px dashed var(--brasa,#c25e7e);border-radius:20px;padding:16px;margin-bottom:24px}",
    ".mao-slot .visor{flex:1;min-width:170px;text-align:center;font-family:var(--display,Impact,sans-serif);text-transform:uppercase;font-size:1.35rem;letter-spacing:.04em;padding:10px;border-radius:14px;background:var(--creme,#faeff3);border:1px solid var(--borda,#ecd3dc)}",
    ".mao-slot button{border:0;border-radius:40px;padding:14px 24px;background:var(--brasa,#c25e7e);color:#fff;font-weight:700;font-size:1.02rem;cursor:pointer}",
    ".mao-slot button:disabled{opacity:.55;cursor:wait}",
    ".mao-resumo{background:#fff;border:1px solid var(--borda,#ecd3dc);border-radius:20px;padding:18px;margin-bottom:16px}",
    ".mao-resumo b{display:block;margin-bottom:4px}",
    ".mao-resumo p{color:var(--texto2,#6e5560)}",
    "@media(max-width:820px){.mao-grade{grid-template-columns:1fr}.mao-palco{max-width:420px;margin:0 auto;width:100%}}"
  ].join("\n");
  document.head.appendChild(css);

  // ---------- Mão em SVG (desenho próprio, paramétrico) ----------
  // dedos: centro x, topo y, largura, base y, inclinação
  var dedos = [
    { x: 122, topo: 266, larg: 56, base: 432, giro: -32, unhaH: 50 },   // polegar
    { x: 158, topo: 118, larg: 52, base: 332, giro: -4, unhaH: 56 },   // indicador
    { x: 216, topo: 76, larg: 54, base: 340, giro: -1, unhaH: 60 },    // médio
    { x: 274, topo: 98, larg: 52, base: 336, giro: 2, unhaH: 56 },     // anelar
    { x: 328, topo: 156, larg: 44, base: 326, giro: 7, unhaH: 46 }     // mindinho
  ];
  function caminhoDedo(d) {
    var m = d.larg / 2, x = d.x, t = d.topo, b = d.base;
    return "M" + (x - m) + "," + b +
      " C" + (x - m) + "," + (t + 90) + " " + (x - m + 2) + "," + (t + 34) + " " + (x - m + 7) + "," + (t + 15) +
      " C" + (x - m + 12) + "," + (t + 2) + " " + (x - 9) + "," + (t - 3) + " " + x + "," + (t - 3) +
      " C" + (x + 9) + "," + (t - 3) + " " + (x + m - 12) + "," + (t + 2) + " " + (x + m - 7) + "," + (t + 15) +
      " C" + (x + m - 2) + "," + (t + 34) + " " + (x + m) + "," + (t + 90) + " " + (x + m) + "," + b;
  }
  function caminhoUnha(d, formato) {
    var w = d.larg * 0.64, m = w / 2, x = d.x, t = d.topo + 9, h = d.unhaH, b = t + h;
    if (formato === "quadrada") {
      return "M" + (x - m) + "," + b + " L" + (x - m) + "," + (t + 8) +
        " Q" + (x - m) + "," + t + " " + (x - m + 8) + "," + t +
        " L" + (x + m - 8) + "," + t + " Q" + (x + m) + "," + t + " " + (x + m) + "," + (t + 8) +
        " L" + (x + m) + "," + b + " Q" + x + "," + (b + 7) + " " + (x - m) + "," + b + " Z";
    }
    if (formato === "redonda") {
      return "M" + (x - m) + "," + b +
        " C" + (x - m) + "," + (t + h * 0.32) + " " + (x - m * 0.72) + "," + t + " " + x + "," + t +
        " C" + (x + m * 0.72) + "," + t + " " + (x + m) + "," + (t + h * 0.32) + " " + (x + m) + "," + b +
        " Q" + x + "," + (b + 8) + " " + (x - m) + "," + b + " Z";
    }
    // amendoada: ponta suave no topo
    return "M" + (x - m) + "," + b +
      " C" + (x - m) + "," + (t + h * 0.42) + " " + (x - m * 0.55) + "," + (t + 6) + " " + x + "," + (t - 4) +
      " C" + (x + m * 0.55) + "," + (t + 6) + " " + (x + m) + "," + (t + h * 0.42) + " " + (x + m) + "," + b +
      " Q" + x + "," + (b + 8) + " " + (x - m) + "," + b + " Z";
  }
  function brilhos(x, y, w, h, n, cor) {
    var s = "", pontos = [[.25,.3],[.62,.18],[.8,.45],[.4,.58],[.68,.74],[.28,.82],[.52,.4],[.85,.78]];
    for (var i = 0; i < Math.min(n, pontos.length); i++) {
      var px = x - w / 2 + pontos[i][0] * w, py = y + pontos[i][1] * h, r = 2.4 + (i % 3);
      s += '<path d="M' + px + "," + (py - r * 1.7) + " L" + (px + r * .55) + "," + (py - r * .55) +
        " L" + (px + r * 1.7) + "," + py + " L" + (px + r * .55) + "," + (py + r * .55) +
        " L" + px + "," + (py + r * 1.7) + " L" + (px - r * .55) + "," + (py + r * .55) +
        " L" + (px - r * 1.7) + "," + py + " L" + (px - r * .55) + "," + (py - r * .55) +
        ' Z" fill="' + cor + '" opacity=".9"/>';
    }
    return s;
  }
  function enfeiteUnha(i, d, corIdx) {
    var cor = CORES[corIdx], w = d.larg * 0.64, x = d.x, t = d.topo + 9, h = d.unhaH;
    var estilo = estado.estilo;
    if (estilo === "filha-unica") estilo = i === 3 ? "glitter" : "lisa";
    var s = "";
    if (estilo === "francesinha") {
      s += '<path d="M' + (x - w / 2) + "," + (t + h * .3) + " Q" + x + "," + (t + h * .52) + " " + (x + w / 2) + "," + (t + h * .3) +
        " L" + (x + w / 2) + "," + (t - 6) + " L" + (x - w / 2) + "," + (t - 6) + ' Z" fill="#fffaf2"/>';
    } else if (estilo === "glitter" || cor.nome.indexOf("glitter") >= 0) {
      s += brilhos(x, t, w, h, 8, "#fff3c4") + brilhos(x, t + 6, w * .8, h * .8, 5, "#ffffff");
    } else if (estilo === "bolinhas") {
      [[.3,.3],[.66,.24],[.5,.52],[.28,.72],[.72,.68]].forEach(function (p) {
        s += '<circle cx="' + (x - w / 2 + p[0] * w) + '" cy="' + (t + p[1] * h) + '" r="3.4" fill="#fffaf2" opacity=".95"/>';
      });
    } else if (estilo === "coracao") {
      var cx = x, cy = t + h * .52, r = w * .21;
      s += '<path d="M' + cx + "," + (cy + r * 1.15) +
        " C" + (cx - r * 1.7) + "," + (cy - r * .15) + " " + (cx - r * .95) + "," + (cy - r * 1.25) + " " + cx + "," + (cy - r * .45) +
        " C" + (cx + r * .95) + "," + (cy - r * 1.25) + " " + (cx + r * 1.7) + "," + (cy - r * .15) + " " + cx + "," + (cy + r * 1.15) +
        ' Z" fill="#fffaf2" opacity=".95"/>';
    }
    // brilho de esmalte (luz) sempre, para parecer unha de verdade
    s += '<ellipse cx="' + (x - w * .2) + '" cy="' + (t + h * .34) + '" rx="' + (w * .13) + '" ry="' + (h * .24) +
      '" fill="#ffffff" opacity=".38" transform="rotate(-14 ' + x + " " + (t + h / 2) + ')"/>';
    return s;
  }
  function corDaUnha(i) {
    if (estado.excecoes[i] != null) return estado.excecoes[i];
    if (estado.estilo === "filha-unica" && i === 3) return 8; // dourado glitter
    return estado.cor;
  }
  function svgMao() {
    var defs = '<defs><linearGradient id="pele" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#f6cfae"/><stop offset=".55" stop-color="#eab086"/><stop offset="1" stop-color="#d89468"/></linearGradient>' +
      '<radialGradient id="fundo-mao" cx=".5" cy=".38" r=".75">' +
      '<stop offset="0" stop-color="#fff7fa"/><stop offset="1" stop-color="#f6cfdd"/></radialGradient>';
    CORES.forEach(function (c, i) {
      defs += '<linearGradient id="grad-' + i + '" x1="0" y1="1" x2="0" y2="0">' +
        '<stop offset="0" stop-color="' + c.hex + '"/><stop offset="1" stop-color="' + c.claro + '"/></linearGradient>';
    });
    dedos.forEach(function (d, i) {
      defs += '<clipPath id="clip-unha-' + i + '"><path d="' + caminhoUnha(d, estado.formato) + '"/></clipPath>';
    });
    defs += "</defs>";
    var s = '<svg viewBox="0 0 420 545" role="img" aria-label="Mão ilustrada com unhas que mudam de cor conforme sua escolha">' + defs;
    s += '<circle cx="212" cy="272" r="196" fill="url(#fundo-mao)"/>';
    s += brilhos(212, 66, 330, 120, 6, "#e8a7bd");
    // palma + pulso (atrás dos dedos)
    s += '<path d="M118,318 C104,402 122,486 168,528 L292,528 C338,492 356,408 346,318 ' +
      'C340,262 322,232 300,224 L168,224 C140,234 124,268 118,318 Z" fill="url(#pele)" stroke="#b97a56" stroke-width="2.5"/>';
    // dedos (polegar por último, na frente da palma)
    var ordem = [4, 1, 2, 3, 0];
    ordem.forEach(function (i) {
      var d = dedos[i];
      s += '<g transform="rotate(' + d.giro + " " + d.x + " " + d.base + ')">';
      s += '<path d="' + caminhoDedo(d) + '" fill="url(#pele)" stroke="#b97a56" stroke-width="2.5"/>';
      // dobrinhas dos dedos
      [.42, .66].forEach(function (f) {
        var y = d.topo + (d.base - d.topo) * f, m = d.larg * .34;
        s += '<path d="M' + (d.x - m) + "," + y + " Q" + d.x + "," + (y + 7) + " " + (d.x + m) + "," + y +
          '" fill="none" stroke="#c98a5f" stroke-width="2" opacity=".55" stroke-linecap="round"/>';
      });
      if (i === 3) { // anel no anelar
        var ya = d.base - 58;
        s += '<path d="M' + (d.x - d.larg / 2 - 1) + "," + ya + " Q" + d.x + "," + (ya + 13) + " " + (d.x + d.larg / 2 + 1) + "," + ya +
          '" fill="none" stroke="#c9971c" stroke-width="6" stroke-linecap="round"/>' +
          '<circle cx="' + d.x + '" cy="' + (ya + 8) + '" r="6.5" fill="#bfe3f2" stroke="#8fb8c9" stroke-width="1.6"/>';
      }
      var corIdx = corDaUnha(i), cor = CORES[corIdx];
      var preench = estado.estilo === "degrade" ? "url(#grad-" + corIdx + ")" : cor.hex;
      s += '<g class="unha' + (estado.selecionada === i ? " selecionada" : "") + '" data-unha="' + i +
        '" tabindex="0" role="button" aria-label="Unha do dedo ' + DEDOS[i] + ": " + cor.nome + '. Toque para pintar só ela">';
      s += '<path d="' + caminhoUnha(d, estado.formato) + '" fill="' + preench +
        '" stroke="rgba(120,60,40,.45)" stroke-width="1.6"/>';
      s += '<g clip-path="url(#clip-unha-' + i + ')">' + enfeiteUnha(i, d, corIdx) + "</g>";
      if (estado.selecionada === i) {
        s += '<path d="' + caminhoUnha(d, estado.formato) + '" fill="none" stroke="#9c4662" stroke-width="3" stroke-dasharray="6 5"/>';
      }
      s += "</g></g>";
    });
    // pulseira no pulso
    s += '<path d="M150,502 Q232,528 316,500" fill="none" stroke="#c9971c" stroke-width="5" stroke-linecap="round" opacity=".9"/>' +
      '<circle cx="233" cy="519" r="7" fill="#c25e7e" stroke="#9c4662" stroke-width="1.6"/>';
    s += "</svg>";
    return s;
  }

  // ---------- Seção ----------
  var sec = document.createElement("section");
  sec.className = "mao-sec";
  sec.id = "mao-interativa";
  sec.innerHTML =
    '<div class="wrap"><span class="kicker">💅 Monte suas unhas</span>' +
    "<h2>Escolha a cor, veja na mão</h2>" +
    '<p class="intro">Toque numa cor e veja o resultado na hora. Quer uma unha diferente das outras? Toque nela primeiro e depois escolha a cor. ' +
    "No fim, agende pelo WhatsApp já com a sua escolha na mensagem.</p>" +
    '<div class="mao-grade"><div class="mao-palco"><div id="mao-svg"></div>' +
    '<p class="mao-dica" id="mao-dica">Toque numa unha para pintar só ela.</p></div>' +
    "<div>" +
    '<div class="mao-slot"><div class="visor" id="mao-visor" aria-live="polite">🎰 Que cor hoje?</div>' +
    '<button type="button" id="mao-sortear">🎰 Sortear cor</button></div>' +
    '<div class="mao-grupo"><h3>1 · Cor do esmalte</h3><div class="mao-cores" id="mao-cores"></div></div>' +
    '<div class="mao-grupo"><h3>2 · Estilo</h3><div class="mao-chips" id="mao-estilos"></div></div>' +
    '<div class="mao-grupo"><h3>3 · Formato da unha</h3><div class="mao-chips" id="mao-formatos"></div></div>' +
    '<div class="mao-resumo"><b>Sua escolha</b><p id="mao-resumo"></p></div>' +
    '<a class="cta zap" id="mao-agendar" target="_blank" rel="noopener">Agendar pelo WhatsApp com essa escolha</a>' +
    "</div></div></div>";
  hero.insertAdjacentElement("afterend", sec);

  var elSvg = sec.querySelector("#mao-svg"), elDica = sec.querySelector("#mao-dica"),
      elResumo = sec.querySelector("#mao-resumo"), elAgendar = sec.querySelector("#mao-agendar"),
      elVisor = sec.querySelector("#mao-visor"), elSortear = sec.querySelector("#mao-sortear");

  function nomeEstilo() { return ESTILOS.filter(function (e) { return e.id === estado.estilo; })[0].nome; }
  function nomeFormato() { return FORMATOS.filter(function (f) { return f.id === estado.formato; })[0].nome; }
  function resumo() {
    var txt = CORES[estado.cor].nome + " · " + nomeEstilo() + " · formato " + nomeFormato().toLowerCase();
    var exc = Object.keys(estado.excecoes);
    if (exc.length) {
      txt += " · " + exc.map(function (i) {
        return DEDOS[i] + " " + CORES[estado.excecoes[i]].nome.toLowerCase();
      }).join(", ");
    }
    return txt;
  }
  function desenhar() {
    elSvg.innerHTML = svgMao();
    elSvg.querySelectorAll("[data-unha]").forEach(function (n) {
      function escolher() {
        var i = Number(n.getAttribute("data-unha"));
        estado.selecionada = estado.selecionada === i ? null : i;
        desenhar();
      }
      n.addEventListener("click", escolher);
      n.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(); }
      });
    });
    elDica.textContent = estado.selecionada == null
      ? "Toque numa unha para pintar só ela."
      : "Unha do dedo " + DEDOS[estado.selecionada] + " selecionada — agora toque numa cor. Toque nela de novo para voltar a pintar todas.";
    elResumo.textContent = resumo();
    var zap = LOJA.whatsapp || "";
    elAgendar.href = "https://wa.me/" + zap + "?text=" + encodeURIComponent(
      "Olá! Quero agendar um horário. Minha escolha de unha: " + resumo() + ".");
    sec.querySelectorAll("#mao-cores .mao-cor").forEach(function (b, i) {
      b.setAttribute("aria-pressed", i === estado.cor && estado.selecionada == null ? "true" : "false");
    });
    sec.querySelectorAll("#mao-estilos .mao-chip").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-id") === estado.estilo ? "true" : "false");
    });
    sec.querySelectorAll("#mao-formatos .mao-chip").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-id") === estado.formato ? "true" : "false");
    });
  }

  // controles
  var caixaCores = sec.querySelector("#mao-cores");
  CORES.forEach(function (c, i) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "mao-cor"; b.setAttribute("aria-pressed", "false");
    b.innerHTML = '<i style="background:' + c.hex + '"></i><span></span>';
    b.querySelector("span").textContent = c.nome;
    b.addEventListener("click", function () {
      if (estado.selecionada != null) estado.excecoes[estado.selecionada] = i;
      else { estado.cor = i; estado.excecoes = {}; }
      elVisor.textContent = "💅 " + c.nome;
      desenhar();
    });
    caixaCores.appendChild(b);
  });
  function chips(caixa, lista, aoClicar) {
    lista.forEach(function (item) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "mao-chip"; b.textContent = item.nome;
      b.setAttribute("data-id", item.id); b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { aoClicar(item.id); desenhar(); });
      caixa.appendChild(b);
    });
  }
  chips(sec.querySelector("#mao-estilos"), ESTILOS, function (id) { estado.estilo = id; });
  chips(sec.querySelector("#mao-formatos"), FORMATOS, function (id) { estado.formato = id; });

  // slot machine de brincadeira: gira cores/estilos e para numa escolha
  var girando = false;
  elSortear.addEventListener("click", function () {
    if (girando) return;
    var corFinal = Math.floor(Math.random() * CORES.length);
    var estiloFinal = ESTILOS[Math.floor(Math.random() * ESTILOS.length)].id;
    function aplicarFinal() {
      estado.cor = corFinal; estado.estilo = estiloFinal;
      estado.excecoes = {}; estado.selecionada = null;
      elVisor.textContent = "🎉 " + CORES[corFinal].nome + " · " +
        ESTILOS.filter(function (e) { return e.id === estiloFinal; })[0].nome;
      desenhar();
    }
    if (reduzMovimento) { aplicarFinal(); return; }
    girando = true; elSortear.disabled = true;
    var inicio = Date.now(), duracao = 1500, passo = 0;
    (function girar() {
      var t = (Date.now() - inicio) / duracao;
      if (t >= 1) { girando = false; elSortear.disabled = false; aplicarFinal(); return; }
      var i = Math.floor(Math.random() * CORES.length);
      elVisor.textContent = "🎰 " + CORES[i].nome;
      estado.cor = i; desenhar();
      passo++;
      setTimeout(girar, 60 + t * t * 220);
    })();
  });

  desenhar();
})();

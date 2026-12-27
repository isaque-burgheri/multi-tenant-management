// ============================================================================
// MÃO INTERATIVA — só categoria manicure (carregado pelo loja.js).
// Mão REALISTA (foto gerada por IA, /media/mao-manicure.webp) com máscaras
// SVG calibradas sobre cada unha: cada design tocado é pintado na foto.
// Alavanca de slot machine sorteia CINCO designs, um por dedo.
// A escolha vai junto no WhatsApp. Adaptado de referências do ramo, sem
// copiar assets ou marca de terceiros.
// ============================================================================
(function () {
  if (!window.LOJA || LOJA.categoria !== "manicure") return;
  var hero = document.querySelector(".hero");
  if (!hero || document.getElementById("mao-interativa")) return;

  var CORES = [
    { nome: "Vermelho clássico", hex: "#b81f28", claro: "#e05252" },
    { nome: "Nude", hex: "#d9a184", claro: "#eec9b2" },
    { nome: "Rosa bebê", hex: "#f0a0b8", claro: "#fbd3dd" },
    { nome: "Preto", hex: "#1d1d1f", claro: "#4a4a4e" },
    { nome: "Branco", hex: "#f6f0e6", claro: "#ffffff" },
    { nome: "Vinho", hex: "#650f20", claro: "#93263a" },
    { nome: "Azul", hex: "#1f4c96", claro: "#527fc0" },
    { nome: "Verde", hex: "#176b45", claro: "#3da06e" },
    { nome: "Dourado glitter", hex: "#c9971c", claro: "#eed27a" },
    { nome: "Lilás", hex: "#9373c2", claro: "#c3aee0" }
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
  var DEDOS = ["polegar", "indicador", "médio", "anelar", "mindinho"];
  // Máscaras calibradas sobre a foto (viewBox 1000x1250 = proporção da imagem).
  // cx = centro, topo = ponta da unha, w/h = largura/altura, giro = inclinação.
  var UNHAS = [
    { cx: 185, topo: 528, w: 60, h: 128, giro: -20 },  // polegar
    { cx: 367, topo: 142, w: 52, h: 122, giro: -2 },   // indicador
    { cx: 497, topo: 76,  w: 55, h: 130, giro: 0 },    // médio
    { cx: 615, topo: 145, w: 51, h: 124, giro: 1 },    // anelar
    { cx: 756, topo: 321, w: 41, h: 109, giro: 3 }     // mindinho
  ];
  // design por dedo: {cor, estilo}
  var designs = DEDOS.map(function () { return { cor: 0, estilo: "lisa" }; });
  var selecionada = null;
  var reduzMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- CSS ----------
  var css = document.createElement("style");
  css.textContent = [
    ".mao-sec{background:linear-gradient(180deg,var(--creme,#faeff3),var(--papel,#fdf8fa));color:var(--marrom,#33222b);padding:clamp(56px,9vw,110px) 0}",
    ".mao-sec .kicker{color:var(--brasa-esc,#9c4662)}",
    ".mao-sec h2{font-family:var(--display,Impact,sans-serif);font-weight:400;text-transform:uppercase;font-size:clamp(2.2rem,5.4vw,4.2rem);line-height:.95;max-width:16ch}",
    ".mao-sec .intro{margin-top:12px;max-width:560px;color:var(--texto2,#6e5560);font-size:1.05rem}",
    ".mao-grade{display:grid;grid-template-columns:minmax(280px,440px) 1fr;gap:clamp(22px,4vw,54px);margin-top:40px;align-items:start}",
    ".mao-palco{background:#f7e3ea;border:1px solid var(--borda,#ecd3dc);border-radius:28px;padding:10px 10px 4px;box-shadow:0 24px 50px -30px rgba(51,34,43,.45)}",
    ".mao-foto{position:relative;border-radius:20px;overflow:hidden;line-height:0}",
    ".mao-foto img{width:100%;height:auto;display:block}",
    ".mao-foto svg{position:absolute;inset:0;width:100%;height:100%}",
    ".mao-dica{text-align:center;font-size:.9rem;color:var(--texto2,#6e5560);padding:10px 14px 12px;line-height:1.45}",
    ".unha{cursor:pointer;transition:filter .2s}",
    ".unha:hover,.unha:focus-visible{filter:brightness(1.14) drop-shadow(0 0 7px rgba(194,94,126,.9));outline:none}",
    ".unha.selecionada{filter:drop-shadow(0 0 8px rgba(156,70,98,1))}",
    ".mao-grupo{margin-bottom:24px}",
    ".mao-grupo h3{font-size:.92rem;letter-spacing:.1em;text-transform:uppercase;margin-bottom:12px}",
    ".mao-cores{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:10px}",
    ".mao-cor{display:flex;flex-direction:column;align-items:center;gap:7px;background:#fff;border:2px solid var(--borda,#ecd3dc);border-radius:16px;padding:12px 6px 10px;cursor:pointer;font-size:.8rem;font-weight:600;line-height:1.2;text-align:center}",
    ".mao-cor i{width:34px;height:34px;border-radius:50% 50% 50% 50%/62% 62% 38% 38%;border:2px solid rgba(51,34,43,.18);box-shadow:inset -5px -7px 0 rgba(0,0,0,.12),inset 4px 6px 0 rgba(255,255,255,.35)}",
    ".mao-cor[aria-pressed=true]{border-color:var(--brasa,#c25e7e);box-shadow:inset 0 0 0 1px var(--brasa,#c25e7e)}",
    ".mao-chips{display:flex;flex-wrap:wrap;gap:8px}",
    ".mao-chip{border:2px solid var(--borda,#ecd3dc);background:#fff;border-radius:30px;padding:9px 16px;font-weight:600;cursor:pointer}",
    ".mao-chip[aria-pressed=true]{background:var(--marrom,#33222b);color:var(--creme,#faeff3);border-color:var(--marrom,#33222b)}",
    ".mao-slot{display:flex;gap:14px;align-items:stretch;background:#fff;border:2px dashed var(--brasa,#c25e7e);border-radius:20px;padding:16px;margin-bottom:24px}",
    ".mao-slot .visor{flex:1;text-align:center;font-family:var(--display,Impact,sans-serif);text-transform:uppercase;font-size:1.22rem;letter-spacing:.03em;line-height:1.35;padding:12px 10px;border-radius:14px;background:var(--creme,#faeff3);border:1px solid var(--borda,#ecd3dc);display:flex;align-items:center;justify-content:center}",
    ".mao-alavanca{display:flex;flex-direction:column;align-items:center;gap:8px;background:none;border:0;cursor:pointer;padding:2px 4px;font-weight:700;font-size:.85rem;color:var(--marrom,#33222b)}",
    ".mao-alavanca .trilho{position:relative;width:14px;height:96px;border-radius:8px;background:linear-gradient(180deg,#e9cdd8,#d9a9bc);box-shadow:inset 0 2px 5px rgba(51,34,43,.35)}",
    ".mao-alavanca .haste{position:absolute;left:50%;top:8px;width:6px;height:64px;margin-left:-3px;border-radius:4px;background:linear-gradient(90deg,#8a8f98,#d7dbe0,#8a8f98);transform-origin:50% 100%;transition:transform .45s cubic-bezier(.6,-.2,.4,1.4)}",
    ".mao-alavanca .bola{position:absolute;left:50%;top:-6px;width:30px;height:30px;margin-left:-15px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ff8fa3,#c1272d 65%,#8f1620);box-shadow:0 4px 10px rgba(51,34,43,.4)}",
    ".mao-alavanca.puxando .haste{transform:rotate(38deg)}",
    ".mao-alavanca:disabled{opacity:.55;cursor:wait}",
    ".mao-resumo{background:#fff;border:1px solid var(--borda,#ecd3dc);border-radius:20px;padding:18px;margin-bottom:16px}",
    ".mao-resumo b{display:block;margin-bottom:4px}",
    ".mao-resumo p{color:var(--texto2,#6e5560);line-height:1.55}",
    "@media(max-width:820px){.mao-grade{grid-template-columns:1fr}.mao-palco{max-width:430px;margin:0 auto;width:100%}}",
    "@media(prefers-reduced-motion:reduce){.mao-alavanca .haste{transition:none}}"
  ].join("\n");
  document.head.appendChild(css);

  // ---------- Máscara de unha sobre a foto ----------
  function caminhoUnha(u) {
    var m = u.w / 2, x = u.cx, t = u.topo, h = u.h, b = t + h;
    // amendoada: ponta suave, laterais acompanhando a unha real, base curva (cutícula)
    return "M" + (x - m) + "," + b +
      " C" + (x - m) + "," + (t + h * .40) + " " + (x - m * .58) + "," + (t + h * .06) + " " + x + "," + t +
      " C" + (x + m * .58) + "," + (t + h * .06) + " " + (x + m) + "," + (t + h * .40) + " " + (x + m) + "," + b +
      " Q" + x + "," + (b + h * .07) + " " + (x - m) + "," + b + " Z";
  }
  function brilhos(u, n, cor) {
    var s = "", pontos = [[.25,.3],[.62,.18],[.8,.45],[.4,.58],[.68,.74],[.28,.82],[.52,.4],[.85,.78],[.45,.15],[.18,.55]];
    for (var i = 0; i < Math.min(n, pontos.length); i++) {
      var px = u.cx - u.w / 2 + pontos[i][0] * u.w, py = u.topo + pontos[i][1] * u.h, r = u.w * .055 + (i % 3) * 1.6;
      s += '<path d="M' + px + "," + (py - r * 1.7) + " L" + (px + r * .55) + "," + (py - r * .55) +
        " L" + (px + r * 1.7) + "," + py + " L" + (px + r * .55) + "," + (py + r * .55) +
        " L" + px + "," + (py + r * 1.7) + " L" + (px - r * .55) + "," + (py + r * .55) +
        " L" + (px - r * 1.7) + "," + py + " L" + (px - r * .55) + "," + (py - r * .55) +
        ' Z" fill="' + cor + '" opacity=".95"/>';
    }
    return s;
  }
  function enfeite(u, design, i) {
    var cor = CORES[design.cor], x = u.cx, t = u.topo, h = u.h, w = u.w;
    var estilo = design.estilo;
    if (estilo === "filha-unica") estilo = i === 3 ? "glitter" : "lisa";
    var s = "";
    if (estilo === "francesinha") {
      s += '<path d="M' + (x - w / 2) + "," + (t + h * .30) + " Q" + x + "," + (t + h * .54) + " " + (x + w / 2) + "," + (t + h * .30) +
        " L" + (x + w / 2) + "," + (t - 8) + " L" + (x - w / 2) + "," + (t - 8) + ' Z" fill="#fffaf2"/>';
    } else if (estilo === "glitter" || cor.nome.indexOf("glitter") >= 0) {
      s += brilhos(u, 10, "#fff3c4") + brilhos({ cx: x, topo: t + 8, w: w * .8, h: h * .82 }, 6, "#ffffff");
    } else if (estilo === "bolinhas") {
      [[.3,.3],[.66,.24],[.5,.52],[.28,.72],[.72,.68]].forEach(function (p) {
        s += '<circle cx="' + (x - w / 2 + p[0] * w) + '" cy="' + (t + p[1] * h) + '" r="' + (w * .075) + '" fill="#fffaf2" opacity=".95"/>';
      });
    } else if (estilo === "coracao") {
      var cy = t + h * .52, r = w * .21;
      s += '<path d="M' + x + "," + (cy + r * 1.15) +
        " C" + (x - r * 1.7) + "," + (cy - r * .15) + " " + (x - r * .95) + "," + (cy - r * 1.25) + " " + x + "," + (cy - r * .45) +
        " C" + (x + r * .95) + "," + (cy - r * 1.25) + " " + (x + r * 1.7) + "," + (cy - r * .15) + " " + x + "," + (cy + r * 1.15) +
        ' Z" fill="#fffaf2" opacity=".95"/>';
    }
    // luz do esmalte: reflexo alongado, como na foto
    s += '<ellipse cx="' + (x - w * .18) + '" cy="' + (t + h * .36) + '" rx="' + (w * .11) + '" ry="' + (h * .23) +
      '" fill="#ffffff" opacity=".42" transform="rotate(-10 ' + x + " " + (t + h / 2) + ')"/>';
    // sombra suave na cutícula para assentar a máscara na unha real
    s += '<path d="M' + (x - w / 2) + "," + (t + h * .94) + " Q" + x + "," + (t + h * 1.06) + " " + (x + w / 2) + "," + (t + h * .94) +
      " L" + (x + w / 2) + "," + (t + h * 1.12) + " L" + (x - w / 2) + "," + (t + h * 1.12) + ' Z" fill="rgba(90,40,30,.18)"/>';
    return s;
  }
  function svgMascara() {
    var defs = "<defs>";
    CORES.forEach(function (c, i) {
      defs += '<linearGradient id="grad-' + i + '" x1="0" y1="1" x2="0" y2="0">' +
        '<stop offset="0" stop-color="' + c.hex + '"/><stop offset="1" stop-color="' + c.claro + '"/></linearGradient>';
      defs += '<linearGradient id="solido-' + i + '" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0" stop-color="' + c.hex + '"/><stop offset=".45" stop-color="' + c.claro +
        '"/><stop offset="1" stop-color="' + c.hex + '"/></linearGradient>';
    });
    UNHAS.forEach(function (u, i) {
      defs += '<clipPath id="clip-unha-' + i + '"><path d="' + caminhoUnha(u) + '"/></clipPath>';
    });
    defs += "</defs>";
    var s = '<svg viewBox="0 0 1000 1250" preserveAspectRatio="none" aria-label="Unhas da mão que mudam de design conforme sua escolha">' + defs;
    UNHAS.forEach(function (u, i) {
      var design = designs[i], cor = CORES[design.cor];
      var corEfetiva = design.estilo === "filha-unica" && i === 3 ? CORES[8] : cor;
      var idxEfetivo = design.estilo === "filha-unica" && i === 3 ? 8 : design.cor;
      var preench = design.estilo === "degrade" ? "url(#grad-" + idxEfetivo + ")" : "url(#solido-" + idxEfetivo + ")";
      var cy = u.topo + u.h / 2;
      s += '<g transform="rotate(' + u.giro + " " + u.cx + " " + cy + ')">';
      s += '<g class="unha' + (selecionada === i ? " selecionada" : "") + '" data-unha="' + i +
        '" tabindex="0" role="button" aria-label="Unha do dedo ' + DEDOS[i] + ": " + corEfetiva.nome +
        '. Toque para pintar só ela">';
      // área de toque um pouco maior que a unha
      s += '<path d="' + caminhoUnha({ cx: u.cx, topo: u.topo - 14, w: u.w + 34, h: u.h + 30 }) + '" fill="transparent"/>';
      s += '<path d="' + caminhoUnha(u) + '" fill="' + preench + '" fill-opacity=".94"/>';
      s += '<g clip-path="url(#clip-unha-' + i + ')">' + enfeite(u, design, i) + "</g>";
      if (selecionada === i) {
        s += '<path d="' + caminhoUnha({ cx: u.cx, topo: u.topo - 7, w: u.w + 14, h: u.h + 14 }) +
          '" fill="none" stroke="#9c4662" stroke-width="5" stroke-dasharray="11 9"/>';
      }
      s += "</g></g>";
    });
    return s + "</svg>";
  }

  // ---------- Seção ----------
  var sec = document.createElement("section");
  sec.className = "mao-sec";
  sec.id = "mao-interativa";
  sec.innerHTML =
    '<div class="wrap"><span class="kicker">💅 Monte suas unhas</span>' +
    "<h2>Escolha o design, veja na mão</h2>" +
    '<p class="intro">Toque num design e ele é pintado na mão na hora. Quer uma unha diferente das outras? Toque nela primeiro. ' +
    "Não consegue decidir? Puxe a alavanca: cinco dedos, cinco designs. No fim, agende pelo WhatsApp já com a sua escolha na mensagem.</p>" +
    '<div class="mao-grade"><div class="mao-palco"><div class="mao-foto">' +
    '<img src="/media/mao-manicure.webp" alt="Mão feminina elegante com unhas amendooadas sobre fundo rosé" loading="lazy">' +
    '<div id="mao-svg"></div></div>' +
    '<p class="mao-dica" id="mao-dica">Toque numa unha para pintar só ela.</p></div>' +
    "<div>" +
    '<div class="mao-slot"><div class="visor" id="mao-visor" aria-live="polite">🎰 Que cor hoje?</div>' +
    '<button type="button" class="mao-alavanca" id="mao-sortear" aria-label="Puxar a alavanca e sortear cinco designs, um por dedo">' +
    '<span class="trilho"><span class="haste"><span class="bola"></span></span></span><span>Puxar a<br>alavanca</span></button></div>' +
    '<div class="mao-grupo"><h3>1 · Cor do esmalte</h3><div class="mao-cores" id="mao-cores"></div></div>' +
    '<div class="mao-grupo"><h3>2 · Estilo</h3><div class="mao-chips" id="mao-estilos"></div></div>' +
    '<p class="intro" style="margin:0 0 24px">Formato da foto: amendoado. Quer outro formato? É só pedir no WhatsApp ao agendar.</p>' +
    '<div class="mao-resumo"><b>Sua escolha</b><p id="mao-resumo"></p></div>' +
    '<a class="cta zap" id="mao-agendar" target="_blank" rel="noopener">Agendar pelo WhatsApp com essa escolha</a>' +
    "</div></div></div>";
  hero.insertAdjacentElement("afterend", sec);

  var elSvg = sec.querySelector("#mao-svg"), elDica = sec.querySelector("#mao-dica"),
      elResumo = sec.querySelector("#mao-resumo"), elAgendar = sec.querySelector("#mao-agendar"),
      elVisor = sec.querySelector("#mao-visor"), elSortear = sec.querySelector("#mao-sortear");

  function nomeEstilo(id) { return ESTILOS.filter(function (e) { return e.id === id; })[0].nome; }
  function textoDesign(d, i) {
    if (d.estilo === "filha-unica") return i === 3 ? "Dourado glitter · Glitter (filha única)" : CORES[d.cor].nome + " · Lisa";
    return CORES[d.cor].nome + " · " + nomeEstilo(d.estilo);
  }
  function resumo() {
    var iguais = designs.every(function (d) {
      return d.cor === designs[0].cor && d.estilo === designs[0].estilo;
    });
    if (iguais) return textoDesign(designs[0], 0) + " nas cinco unhas · formato amendoado";
    return designs.map(function (d, i) {
      return DEDOS[i] + ": " + textoDesign(d, i).toLowerCase();
    }).join(" · ") + " · formato amendoado";
  }
  function desenhar() {
    elSvg.innerHTML = svgMascara();
    elSvg.querySelectorAll("[data-unha]").forEach(function (n) {
      function escolher() {
        var i = Number(n.getAttribute("data-unha"));
        selecionada = selecionada === i ? null : i;
        desenhar();
      }
      n.addEventListener("click", escolher);
      n.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(); }
      });
    });
    elDica.textContent = selecionada == null
      ? "Toque numa unha para pintar só ela."
      : "Unha do dedo " + DEDOS[selecionada] + " selecionada — agora toque numa cor ou estilo. Toque nela de novo para voltar a pintar todas.";
    elResumo.textContent = resumo();
    var zap = LOJA.whatsapp || "";
    elAgendar.href = "https://wa.me/" + zap + "?text=" + encodeURIComponent(
      "Olá! Quero agendar um horário. Minha escolha de unha: " + resumo() + ".");
    var corAtual = selecionada == null ? designs[0].cor : designs[selecionada].cor;
    var estiloAtual = selecionada == null ? designs[0].estilo : designs[selecionada].estilo;
    sec.querySelectorAll("#mao-cores .mao-cor").forEach(function (b, i) {
      b.setAttribute("aria-pressed", i === corAtual ? "true" : "false");
    });
    sec.querySelectorAll("#mao-estilos .mao-chip").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-id") === estiloAtual ? "true" : "false");
    });
  }
  function aplicarDesign(novo) {
    if (selecionada != null) {
      designs[selecionada] = { cor: novo.cor != null ? novo.cor : designs[selecionada].cor,
                               estilo: novo.estilo || designs[selecionada].estilo };
    } else {
      designs = designs.map(function (d) {
        return { cor: novo.cor != null ? novo.cor : d.cor, estilo: novo.estilo || d.estilo };
      });
    }
    desenhar();
  }

  // controles
  var caixaCores = sec.querySelector("#mao-cores");
  CORES.forEach(function (c, i) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "mao-cor"; b.setAttribute("aria-pressed", "false");
    b.innerHTML = '<i style="background:' + c.hex + '"></i><span></span>';
    b.querySelector("span").textContent = c.nome;
    b.addEventListener("click", function () {
      aplicarDesign({ cor: i });
      elVisor.textContent = "💅 " + c.nome;
    });
    caixaCores.appendChild(b);
  });
  ESTILOS.forEach(function (item) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "mao-chip"; b.textContent = item.nome;
    b.setAttribute("data-id", item.id); b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", function () { aplicarDesign({ estilo: item.id }); });
    sec.querySelector("#mao-estilos").appendChild(b);
  });

  // ---------- Alavanca: cinco dedos, cinco designs ----------
  var girando = false;
  function sortearCinco() {
    var combos = [], usados = {};
    while (combos.length < 5) {
      var cor = Math.floor(Math.random() * CORES.length);
      var estilo = ESTILOS[Math.floor(Math.random() * (ESTILOS.length - 1))].id; // sem filha-unica no sorteio
      if (estilo === "filha-unica") estilo = "glitter";
      var chave = cor + "-" + estilo;
      if (usados[chave]) continue;
      usados[chave] = 1;
      combos.push({ cor: cor, estilo: estilo });
    }
    return combos;
  }
  elSortear.addEventListener("click", function () {
    if (girando) return;
    var finais = sortearCinco();
    selecionada = null;
    function concluir() {
      designs = finais;
      elVisor.textContent = "🎉 Cinco dedos, cinco designs!";
      desenhar();
    }
    if (reduzMovimento) { concluir(); return; }
    girando = true; elSortear.disabled = true;
    elSortear.classList.add("puxando");
    setTimeout(function () { elSortear.classList.remove("puxando"); }, 480);
    var parados = 0, inicio = Date.now();
    var timer = setInterval(function () {
      var decorrido = Date.now() - inicio;
      // cada dedo gira e para em sequência, do polegar ao mindinho
      parados = Math.min(5, Math.floor(decorrido / 420));
      designs = designs.map(function (d, i) {
        if (i < parados) return finais[i];
        return { cor: Math.floor(Math.random() * CORES.length),
                 estilo: ESTILOS[Math.floor(Math.random() * ESTILOS.length)].id };
      });
      elVisor.textContent = "🎰 " + CORES[designs[Math.min(parados, 4)].cor].nome + "…";
      desenhar();
      if (parados >= 5) {
        clearInterval(timer);
        girando = false; elSortear.disabled = false;
        concluir();
      }
    }, 110);
  });

  desenhar();
})();

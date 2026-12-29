// ============================================================================
// IDENTIDADE MULTI-CLIENTE — não há mais negócio fixo neste arquivo.
//
// O slug vem do endereço (/<slug>/...). A identidade (nome, cores, logo,
// WhatsApp, horário...) é buscada do cadastro daquele negócio em
// /api/<slug>/loja e aplicada nas páginas. Chamadas /api/... das telas são
// reescritas automaticamente para /api/<slug>/..., e o armazenamento local
// ganha prefixo do slug (login de um negócio não vaza para outro).
// ============================================================================
(function () {
  var partes = location.pathname.split("/").filter(Boolean);
  var slug = partes[0] || "";
  window.SLUG = slug;

  // --- link antigo sem slug (/motoboy/#acesso=..., /painel/, /fidelidade/#...)
  // A tela certa já foi servida pelo roteador; aqui descobrimos de qual
  // negócio é o link e mudamos para /<slug>/<tela>/, preservando o acesso.
  var TELAS_SEM_SLUG = ["painel", "cozinha", "garcom", "motoboy", "fidelidade", "pedido"];
  if (partes.length === 1 && TELAS_SEM_SLUG.indexOf(slug) >= 0) {
    var telaAntiga = slug;
    var irPara = function (destino) { location.replace("/" + destino + "/" + telaAntiga + "/" + location.hash); };
    var resolvido = false;
    try {
      var mAcesso = /[#&]acesso=([^&]+)/.exec(location.hash);
      if (telaAntiga === "motoboy" && mAcesso) {
        var tok = decodeURIComponent(mAcesso[1]);
        var xr = new XMLHttpRequest();
        xr.open("GET", "/api/motoboy/resolver-acesso", false);
        xr.setRequestHeader("Authorization", "Bearer " + tok);
        xr.send();
        if (xr.status === 200) { resolvido = true; irPara(JSON.parse(xr.responseText).negocio.slug); }
        else window.LINK_ANTIGO_ERRO = "Link de acesso inválido ou antigo. Peça um link novo ao negócio.";
      }
      if (!resolvido && !window.LINK_ANTIGO_ERRO && telaAntiga !== "pedido" && telaAntiga !== "fidelidade") {
        // Login/acesso já guardado neste aparelho diz o negócio.
        var candidatos = {};
        for (var i = 0; i < localStorage.length; i++) {
          var mm = /^([^:]+):(tm-token|tm-moto)$/.exec(localStorage.key(i) || "");
          if (mm && TELAS_SEM_SLUG.indexOf(mm[1]) < 0 && mm[1] !== "admin") candidatos[mm[1]] = true;
        }
        var lista = Object.keys(candidatos);
        if (lista.length === 1) { resolvido = true; irPara(lista[0]); }
      }
    } catch (e) {}
    // pedido/fidelidade com código resolvem pela própria API da tela.
    if (!resolvido && telaAntiga !== "pedido" && telaAntiga !== "fidelidade")
      window.LINK_ANTIGO_SEM_NEGOCIO = telaAntiga;
  }

  // --- armazenamento local separado por negócio ---
  try {
    var ls = window.localStorage;
    var get = ls.getItem.bind(ls), set = ls.setItem.bind(ls), del = ls.removeItem.bind(ls);
    ls.getItem = function (k) { return get(slug + ":" + k); };
    ls.setItem = function (k, v) { return set(slug + ":" + k, v); };
    ls.removeItem = function (k) { return del(slug + ":" + k); };
  } catch (e) {}

  // --- fetch: /api/x vira /api/<slug>/x ---
  var fetchOriginal = window.fetch.bind(window);
  window.fetch = function (entrada, opcoes) {
    if (typeof entrada === "string" && entrada.indexOf("/api/") === 0) {
      entrada = "/api/" + slug + "/" + entrada.slice(5);
    } else if (entrada === "/cardapio.json" || entrada === "cardapio.json") {
      entrada = "/api/" + slug + "/cardapio";
    }
    return fetchOriginal(entrada, opcoes);
  };

  // --- identidade do cadastro (busca síncrona curta: as telas leem LOJA ao abrir) ---
  var LOJA = {
    nome: "Negócio", nomeCurto: "Negócio", cidade: "", endereco: [],
    whatsapp: "", telefoneExibicao: "", instagram: "", siteUrl: location.origin + "/" + slug,
    logo: "", hero: "", heroAlt: "",
    cores: { marrom: "#3a2410", brasa: "#c96a1b", brasaEsc: "#9a4f10", creme: "#f6e9d6",
             papel: "#fff8ee", borda: "#e6d3bb", texto2: "#6b4a3a", verde: "#1f9d55", vermelho: "#c0392b" },
    horario: { fuso: "America/Sao_Paulo", dias: [1,2,3,4,5,6], abreMin: 570, fechaMin: 1200, fechaTexto: "20:00" },
    entrega: { lat: 0, lon: 0, raioKmPadrao: 7.2, taxa: { base: 5, kmBase: 3, porKm: 2 } },
    padroes: { pix: { chave: "", nome: "", cidade: "", exemplo: true }, avaliacao: "" },
    wallet: { issuerName: "", programName: "", logoAlt: "", prefixoCodigo: "SR:" }
  };
  try {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "/api/" + slug + "/loja", false);
    xhr.send();
    if (xhr.status === 200) {
      var dados = JSON.parse(xhr.responseText);
      for (var k in dados) LOJA[k] = dados[k];
      LOJA.siteUrl = location.origin + "/" + slug;
    }
  } catch (e) {}
  window.LOJA = LOJA;

  // --- aplica cores/textos marcados, como no sistema original ---
  var vars = {
    "--marrom": LOJA.cores.marrom, "--brasa": LOJA.cores.brasa,
    "--brasa-esc": LOJA.cores.brasaEsc, "--creme": LOJA.cores.creme,
    "--papel": LOJA.cores.papel, "--borda": LOJA.cores.borda,
    "--texto2": LOJA.cores.texto2, "--verde": LOJA.cores.verde,
    "--vermelho": LOJA.cores.vermelho
  };
  for (var v in vars) document.documentElement.style.setProperty(v, vars[v]);
  function trocar(txt) {
    return String(txt)
      .replace(/\{nome\}/g, LOJA.nome).replace(/\{nomeCurto\}/g, LOJA.nomeCurto)
      .replace(/\{cidade\}/g, LOJA.cidade).replace(/\{whatsapp\}/g, LOJA.whatsapp)
      .replace(/\{telefone\}/g, LOJA.telefoneExibicao).replace(/\{instagram\}/g, LOJA.instagram)
      .replace(/\{endereco1\}/g, LOJA.endereco[0] || "");
  }
  if (document.title) document.title = trocar(document.title);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", LOJA.cores.marrom);
  // Negócio pausado pelo admin: páginas públicas (home, fidelidade,
  // pedido) mostram "fora do ar" em vez de montar o site. Telas da
  // equipe (painel, cozinha, garçom, motoboy) seguem normais — o dono
  // continua trabalhando com o negócio pausado.
  var tela = partes[1] || "";
  var paginaPublica = !tela || tela === "fidelidade" || tela === "pedido";
  function foraDoAr() {
    document.title = LOJA.nome + " — temporariamente fora do ar";
    document.body.innerHTML =
      '<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;' +
      'padding:24px;background:' + LOJA.cores.creme + ';color:' + LOJA.cores.marrom +
      ';font-family:system-ui,sans-serif;text-align:center">' +
      '<div><p style="font-size:44px;margin:0" aria-hidden="true">⏸</p>' +
      '<h1 style="margin:12px 0 8px">' + String(LOJA.nome).replace(/</g, "&lt;") + '</h1>' +
      '<p style="margin:0;font-size:18px">Este negócio está temporariamente fora do ar.</p>' +
      '<p style="margin:8px 0 0">Volte em breve.</p></div></main>';
  }
  function aplicar() {
    if (window.LINK_ANTIGO_SEM_NEGOCIO || window.LINK_ANTIGO_ERRO) {
      document.title = "Link incompleto";
      document.body.innerHTML =
        '<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;' +
        'padding:24px;font-family:system-ui,sans-serif;text-align:center">' +
        '<div><p style="font-size:44px;margin:0" aria-hidden="true">🔗</p>' +
        '<h1 style="margin:12px 0 8px">Este link está incompleto</h1>' +
        '<p style="margin:0;font-size:18px">' +
        (window.LINK_ANTIGO_ERRO || "Ele não diz de qual negócio é esta tela. Abra pelo endereço do negócio, por exemplo: /nome-do-negocio/" + window.LINK_ANTIGO_SEM_NEGOCIO + "/") +
        '</p></div></main>';
      return;
    }
    if (LOJA.pausado && paginaPublica) { foraDoAr(); return; }
    document.querySelectorAll("[data-loja]").forEach(function (n) {
      var campo = n.getAttribute("data-loja");
      if (campo === "endereco") n.innerHTML = LOJA.endereco.join("<br>");
      else if (LOJA[campo] != null) n.textContent = LOJA[campo];
    });
    document.querySelectorAll("[data-loja-texto]").forEach(function (n) {
      n.textContent = trocar(n.getAttribute("data-loja-texto"));
    });
    document.querySelectorAll("[data-loja-href]").forEach(function (n) {
      n.href = trocar(n.getAttribute("data-loja-href"));
    });
    // Links internos ganham o slug: /painel vira /<slug>/painel etc.
    document.querySelectorAll('a[href^="/"]').forEach(function (n) {
      var href = n.getAttribute("href");
      if (/^\/(painel|cozinha|garcom|motoboy|fidelidade|pedido)(\/|$|\?|#)/.test(href)) {
        n.setAttribute("href", "/" + slug + href);
      } else if (href === "/") {
        n.setAttribute("href", "/" + slug + "/");
      }
    });
    // Marca sempre com o nome do próprio negócio.
    document.querySelectorAll("[data-marca-nome]").forEach(function (n) {
      n.textContent = String(LOJA.nomeCurto || LOJA.nome).toUpperCase();
    });
    // Textos do modelo da categoria (negócio novo). Negócio antigo sem
    // textos guardados mantém os textos que já estão na página.
    if (LOJA.textos) {
      var T = LOJA.textos;
      document.querySelectorAll("[data-texto]").forEach(function (n) {
        var campo = n.getAttribute("data-texto");
        if (T[campo]) n.textContent = T[campo];
      });
      if (Array.isArray(T.selos)) document.querySelectorAll("[data-texto-selos]").forEach(function (n) {
        n.innerHTML = T.selos.map(function (x) {
          return "<span>" + String(x).replace(/</g, "&lt;") + "</span>";
        }).join("");
      });
      if (Array.isArray(T.destaques)) {
        document.querySelectorAll("[data-destaque-titulo]").forEach(function (n) {
          var d = T.destaques[Number(n.getAttribute("data-destaque-titulo"))];
          if (d && d.titulo) n.textContent = d.titulo;
        });
        document.querySelectorAll("[data-destaque-texto]").forEach(function (n) {
          var d = T.destaques[Number(n.getAttribute("data-destaque-texto"))];
          if (d && d.texto) n.textContent = d.texto;
        });
      }
    }
    // Luz ambiente: tema do hero acompanha o horário local.
    try {
      var horaLocal = new Date().getHours();
      document.body.classList.add(horaLocal >= 18 || horaLocal < 6 ? "luz-noite" : "luz-dia");
    } catch (e) {}
    // Galeria de fotos reais (só negócio com textos.galeria no cadastro):
    // fotos do produto de verdade, com legenda, antes do cardápio.
    if (LOJA.textos && Array.isArray(LOJA.textos.galeria) && !tela && !LOJA.pausado &&
        !document.querySelector(".galeria-real")) {
      var sec = document.createElement("section");
      sec.className = "secao galeria-real";
      var cab = document.createElement("div"); cab.className = "wrap cab";
      var kick = document.createElement("span"); kick.className = "kicker";
      kick.textContent = "Foto de verdade";
      var h2 = document.createElement("h2");
      h2.textContent = LOJA.textos.galeriaTitulo || "Direto da chapa";
      cab.appendChild(kick); cab.appendChild(h2); sec.appendChild(cab);
      var grade = document.createElement("div"); grade.className = "wrap galeria-grade";
      LOJA.textos.galeria.slice(0, 6).forEach(function (f) {
        if (!f || !f.src) return;
        var fig = document.createElement("figure");
        var img = document.createElement("img");
        img.src = f.src; img.alt = f.legenda || ""; img.loading = "lazy";
        fig.appendChild(img);
        if (f.legenda) {
          var cap = document.createElement("figcaption");
          cap.textContent = f.legenda; fig.appendChild(cap);
        }
        grade.appendChild(fig);
      });
      sec.appendChild(grade);
      var card = document.querySelector("#cardapio");
      if (card && card.parentNode) card.parentNode.insertBefore(sec, card);
      else document.body.appendChild(sec);
    }
    // Hero animado por categoria (leve, código próprio). Negócio antigo
    // sem categoria é restaurante fundador: ingredientes flutuando.
    var anim = (LOJA.textos && LOJA.textos.hero) ||
      ({ restaurante: "ingredientes", pizzaria: "ingredientes", padaria: "trigo", barbearia: "poste",
         salao: "brilho", manicure: "unhas", outro: "fundo" }[LOJA.categoria] || "ingredientes");
    // Vídeo de fundo do modelo da categoria: poster aparece já; o vídeo
    // só carrega sem prefers-reduced-motion, sem economia de dados e
    // fora de conexão muito lenta. Fundador sem textos não ganha vídeo.
    var T2 = LOJA.textos || {};
    var conexao = navigator.connection || {};
    var temVideo = !!(T2.videoHero && document.querySelector(".hero"));
    // Autoplay só sem reduced-motion, sem economia de dados e fora de 2g.
    // Se não puder tocar sozinho, entra botão ▶ (nunca vídeo morto mudo).
    var podeVideo = temVideo &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !conexao.saveData && !/^(slow-2g|2g)$/.test(conexao.effectiveType || "");
    if (T2.posterHero && !LOJA.hero) {
      document.querySelectorAll("[data-loja-hero]").forEach(function (n) {
        n.src = T2.posterHero; n.alt = "";
      });
    }
    document.querySelectorAll("[data-hero-anim]").forEach(function (caixa) {
      var pecas = podeVideo ? [] : {
        ingredientes: ["🍅", "🧀", "🌿", "🍔", "🧅"],
        trigo: ["🌾", "🥐", "🍞", "☕", "🌾"],
        poste: ["✂", "🪒"],
        brilho: ["✦", "✦", "✦", "✦", "✦"],
        unhas: ["💅", "✦", "💅", "✦"],
        fundo: []
      }[anim] || [];
      var pos = [[8, 16], [78, 14], [64, 34], [88, 46], [18, 40]];
      pecas.forEach(function (g, i) {
        var el = document.createElement("span");
        el.className = anim === "brilho" ? "brilho" : "flutua";
        el.textContent = g;
        el.style.left = pos[i % pos.length][0] + "%";
        el.style.top = pos[i % pos.length][1] + "%";
        el.style.animationDelay = (i * 0.9) + "s";
        caixa.appendChild(el);
      });
      if (anim === "poste") {
        var poste = document.createElement("span");
        poste.className = "poste";
        caixa.appendChild(poste);
      }
      if (anim === "fundo" || anim === "unhas" || anim === "brilho") {
        for (var i = 0; i < 5; i++) {
          var b = document.createElement("span");
          b.className = "bolha";
          var tam = 60 + i * 34;
          b.style.width = b.style.height = tam + "px";
          b.style.left = (6 + i * 19) + "%";
          b.style.top = (10 + (i % 3) * 16) + "%";
          b.style.animationDelay = (i * 1.3) + "s";
          caixa.appendChild(b);
        }
      }
    });
    if (temVideo) {
      var heroSec = document.querySelector(".hero");
      var video = document.createElement("video");
      video.className = "fundo-video";
      // Atributos no HTML (não só propriedades): o Chrome mobile só libera
      // autoplay mudo/inline se muted+playsinline estiverem declarados.
      video.setAttribute("muted", ""); video.setAttribute("playsinline", "");
      video.setAttribute("loop", ""); video.setAttribute("preload", "auto");
      video.muted = true; video.defaultMuted = true; video.loop = true;
      video.playsInline = true; video.preload = "auto";
      video.setAttribute("aria-hidden", "true");
      video.setAttribute("tabindex", "-1");
      if (T2.posterHero) video.poster = T2.posterHero;
      heroSec.insertBefore(video, heroSec.firstChild);
      var botao = null;
      var mostrarBotao = function () {
        if (botao) { botao.hidden = false; return; }
        botao = document.createElement("button");
        botao.type = "button"; botao.className = "btn-animacao";
        botao.textContent = "▶ Ver animação";
        botao.addEventListener("click", function () {
          botao.hidden = true;
          if (!video.src) video.src = T2.videoHero;
          tocar(true);
        });
        heroSec.appendChild(botao);
      };
      var tocar = function (manual) {
        if (!video.src) video.src = T2.videoHero;
        var pr = video.play();
        if (pr && pr.catch) pr.catch(function () { if (!manual) mostrarBotao(); });
      };
      if (podeVideo) {
        video.src = T2.videoHero;
        tocar(false);
        // Se o play inicial foi cedo demais, tenta de novo quando houver dados.
        video.addEventListener("canplay", function () { if (video.paused) tocar(false); });
        // Pausa fora da tela / aba escondida: economiza bateria e dados.
        if ("IntersectionObserver" in window) {
          new IntersectionObserver(function (es) {
            es.forEach(function (e) { if (e.isIntersecting) { if (video.paused) tocar(false); } else video.pause(); });
          }, { threshold: 0.05 }).observe(heroSec);
        }
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) video.pause(); else if (video.paused) tocar(false);
        });
      } else {
        mostrarBotao();
      }
    }
    // Categoria de serviço: botão principal agenda pelo WhatsApp.
    if (LOJA.textos && LOJA.textos.ctaWhats && LOJA.whatsapp) {
      document.querySelectorAll('[data-texto="cta"]').forEach(function (a) {
        a.href = "https://wa.me/" + LOJA.whatsapp +
          "?text=" + encodeURIComponent("Olá! Quero agendar um horário.");
        a.target = "_blank"; a.rel = "noopener";
      });
    }
    // PREMIUM — 8 termos de design, só modelos base com categoria na
    // página pública. Fundador sem categoria/textos não entra: visual
    // atual preservado. (CSS em site/index.html, body.premium.)
    if (LOJA.categoria && LOJA.textos && !tela && !LOJA.pausado) {
      document.body.classList.add("premium");
      document.body.setAttribute("data-categoria", LOJA.categoria);
      // 4 · paleta da foto: cores amostradas dos posters de cada categoria
      // (fundo escuro dominante, tom médio e luz do poster).
      var PALETAS_FOTO = {
        restaurante: ["#0f0301", "#653216", "#d9a05b"],
        pizzaria:    ["#050000", "#6f1809", "#e09a52"],
        padaria:     ["#2a0f04", "#9c4c1f", "#db9f62"],
        barbearia:   ["#170304", "#531913", "#cbb8a6"],
        salao:       ["#2a0a0c", "#80382b", "#db8e69"],
        manicure:    ["#3a2436", "#9f5c81", "#f2c9d4"],
        outro:       ["#14181f", "#37567f", "#9db8d9"]
      };
      var paleta = PALETAS_FOTO[LOJA.categoria] || PALETAS_FOTO.outro;
      document.body.style.setProperty("--foto-fundo", paleta[0]);
      document.body.style.setProperty("--foto-meio", paleta[1]);
      document.body.style.setProperty("--foto-luz", paleta[2]);
      var calmoPremium = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var heroPremium = document.querySelector(".hero");
      // 5 · backdrop blur: barra de vidro fosco sobre o hero, com
      // horário/status e o CTA principal (pedir ou agendar).
      if (heroPremium && !heroPremium.querySelector(".barra-vidro")) {
        var ctaHero = heroPremium.querySelector('[data-texto="cta"]');
        var barra = document.createElement("div");
        barra.className = "barra-vidro";
        var quando = document.createElement("div"); quando.className = "quando";
        var statusTxt = document.querySelector("#status span:last-child");
        var bQuando = document.createElement("b");
        bQuando.textContent = statusTxt && statusTxt.textContent ? statusTxt.textContent : "Horário de funcionamento";
        var sQuando = document.createElement("span");
        sQuando.textContent = (LOJA.endereco && LOJA.endereco[0]) || LOJA.cidade || "";
        quando.appendChild(bQuando); quando.appendChild(sQuando);
        barra.appendChild(quando);
        if (ctaHero) {
          var ctaBarra = document.createElement("a");
          ctaBarra.className = "cta brasa";
          ctaBarra.href = ctaHero.getAttribute("href") || "#cardapio";
          if (ctaHero.target) { ctaBarra.target = ctaHero.target; ctaBarra.rel = "noopener"; }
          ctaBarra.textContent = ctaHero.textContent;
          barra.appendChild(ctaBarra);
        }
        heroPremium.appendChild(barra);
      }
      // 6 · parallax leve: mídia desce devagar, texto sobe e some —
      // camadas em velocidades diferentes, só transform, com rAF.
      if (heroPremium && !calmoPremium) {
        var tickParallax = false;
        var aplicarParallax = function () {
          tickParallax = false;
          var y = window.scrollY || 0, alt = heroPremium.offsetHeight || 1;
          if (y > alt) return;
          var midia = heroPremium.querySelectorAll("picture, video.fundo-video");
          midia.forEach(function (m) {
            m.style.transform = "translateY(" + (y * 0.22) + "px) scale(1.08)";
          });
          var conteudo = heroPremium.querySelector(".wrap");
          if (conteudo) {
            conteudo.style.transform = "translateY(" + (y * -0.08) + "px)";
            conteudo.style.opacity = String(Math.max(0, 1 - y / (alt * 0.85)));
          }
        };
        window.addEventListener("scroll", function () {
          if (!tickParallax) { tickParallax = true; requestAnimationFrame(aplicarParallax); }
        }, { passive: true });
        aplicarParallax();
      }
      // 8 · stagger: blocos entram em cascata ao aparecer na tela.
      // Itens do cardápio nascem depois (app.js): observa também o DOM.
      var prepararStagger = function (raiz) {
        var alvos = (raiz || document).querySelectorAll(
          ".grade article, .info > div, .cat .item");
        alvos.forEach(function (n, i) {
          if (n.classList.contains("pre-stagger")) return;
          n.style.setProperty("--i", String(i % 8));
          if (calmoPremium || !("IntersectionObserver" in window)) return;
          n.classList.add("pre-stagger");
          ioStagger.observe(n);
        });
      };
      var ioStagger = null;
      if (!calmoPremium && "IntersectionObserver" in window) {
        ioStagger = new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            if (e.isIntersecting) { e.target.classList.add("vis"); ioStagger.unobserve(e.target); }
          });
        }, { rootMargin: "0px 0px -8% 0px" });
      }
      prepararStagger(document);
      var caixaCats = document.querySelector("#categorias");
      if (caixaCats && "MutationObserver" in window) {
        new MutationObserver(function () { prepararStagger(caixaCats); })
          .observe(caixaCats, { childList: true, subtree: true });
      }
    }
    // Mão interativa: só na página pública da categoria manicure.
    if (LOJA.categoria === "manicure" && !tela && !LOJA.pausado &&
        !document.querySelector('script[src="/manicure.js"]')) {
      var sm = document.createElement("script");
      sm.src = "/manicure.js";
      document.body.appendChild(sm);
    }
    if (LOJA.logo) document.querySelectorAll("[data-loja-logo]").forEach(function (n) { n.src = LOJA.logo; });
    if (LOJA.hero) document.querySelectorAll("[data-loja-hero]").forEach(function (n) { n.src = LOJA.hero; n.alt = LOJA.heroAlt || LOJA.nome; });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", aplicar);
  else aplicar();
})();

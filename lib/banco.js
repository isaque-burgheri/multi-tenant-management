// ============================================================================
// BANCO MULTI-CLIENTE — a "porta única" de acesso a dados.
//
// Regra de ouro do produto: NENHUMA consulta a dado de negócio acontece
// fora da classe Acesso, e Acesso só existe com um negocio_id. Sem a
// etiqueta, a função recusa — rota nova não consegue "esquecer" o filtro.
// O administrador do produto usa a classe Administracao, separada de propósito.
//
// Um único D1 para todos os negócios (limite do plano gratuito e backup
// num lugar só). Cardápio/ajustes que antes ficavam no KV agora ficam na
// tabela `configuracoes`, também etiquetados.
// ============================================================================

const DDL = [
  `CREATE TABLE IF NOT EXISTS negocios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    nome TEXT NOT NULL, nome_curto TEXT NOT NULL DEFAULT '',
    cidade TEXT NOT NULL DEFAULT '', endereco TEXT NOT NULL DEFAULT '[]',
    whatsapp TEXT NOT NULL DEFAULT '', telefone_exibicao TEXT NOT NULL DEFAULT '',
    instagram TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', hero TEXT NOT NULL DEFAULT '',
    hero_alt TEXT NOT NULL DEFAULT '', cores TEXT NOT NULL DEFAULT '{}',
    horario TEXT NOT NULL DEFAULT '{}', entrega TEXT NOT NULL DEFAULT '{}',
    padroes TEXT NOT NULL DEFAULT '{}', wallet TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'ativo', plano TEXT NOT NULL DEFAULT '',
    categoria TEXT NOT NULL DEFAULT '', textos TEXT NOT NULL DEFAULT '',
    criado INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    negocio_id INTEGER REFERENCES negocios(id),
    nome TEXT NOT NULL DEFAULT '', usuario TEXT UNIQUE, email TEXT UNIQUE,
    senha_hash TEXT NOT NULL, papel TEXT NOT NULL DEFAULT 'dono',
    ativo INTEGER NOT NULL DEFAULT 1, criado INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS configuracoes (
    negocio_id INTEGER NOT NULL, chave TEXT NOT NULL, valor TEXT NOT NULL,
    atualizado INTEGER NOT NULL, PRIMARY KEY (negocio_id, chave))`,
  `CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    negocio_id INTEGER NOT NULL, codigo TEXT NOT NULL,
    origem TEXT NOT NULL, status TEXT NOT NULL,
    cliente TEXT, modo TEXT, endereco TEXT, pagamento TEXT, troco TEXT, obs TEXT,
    itens TEXT NOT NULL, total REAL NOT NULL DEFAULT 0, consultar INTEGER NOT NULL DEFAULT 0,
    ip TEXT, criado INTEGER NOT NULL, atualizado INTEGER NOT NULL,
    telefone TEXT, mesa TEXT, fechado TEXT, saiu TEXT, taxa REAL, km REAL,
    chave TEXT, bairro TEXT, lat REAL, lon REAL, fone TEXT,
    UNIQUE (negocio_id, codigo))`,
  `CREATE INDEX IF NOT EXISTS pedidos_neg_status ON pedidos(negocio_id, status, criado)`,
  `CREATE INDEX IF NOT EXISTS pedidos_neg_fone ON pedidos(negocio_id, fone)`,
  `CREATE INDEX IF NOT EXISTS pedidos_neg_ip ON pedidos(negocio_id, ip, criado)`,
  `CREATE TABLE IF NOT EXISTS cozinha_itens (
    negocio_id INTEGER NOT NULL, pedido_id INTEGER NOT NULL, indice INTEGER NOT NULL,
    pronto INTEGER NOT NULL DEFAULT 0, atualizado INTEGER NOT NULL,
    PRIMARY KEY (negocio_id, pedido_id, indice))`,
  `CREATE TABLE IF NOT EXISTS fidelidade_clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    negocio_id INTEGER NOT NULL, codigo TEXT NOT NULL, chave TEXT NOT NULL,
    nome TEXT NOT NULL DEFAULT '', telefone TEXT NOT NULL DEFAULT '', fone TEXT NOT NULL DEFAULT '',
    criado INTEGER NOT NULL, atualizado INTEGER NOT NULL,
    UNIQUE (negocio_id, codigo), UNIQUE (negocio_id, fone))`,
  `CREATE TABLE IF NOT EXISTS fidelidade_selos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    negocio_id INTEGER NOT NULL, cliente_id INTEGER NOT NULL, pedido_id INTEGER,
    tipo TEXT NOT NULL DEFAULT 'pedido', quantidade INTEGER NOT NULL DEFAULT 1,
    motivo TEXT NOT NULL DEFAULT '', criado INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS selos_pedido ON fidelidade_selos(negocio_id, pedido_id, tipo) WHERE pedido_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS fidelidade_premios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    negocio_id INTEGER NOT NULL, cliente_id INTEGER NOT NULL, codigo TEXT NOT NULL,
    premio TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'disponivel',
    criado INTEGER NOT NULL, resgatado INTEGER,
    UNIQUE (negocio_id, codigo))`,
  `CREATE TABLE IF NOT EXISTS fotos (
    id TEXT PRIMARY KEY, negocio_id INTEGER NOT NULL,
    tipo TEXT NOT NULL, dados TEXT NOT NULL, criado INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS fotos_neg ON fotos(negocio_id)`,
  // Auditoria do administrador: registra ações irreversíveis (exclusão de
  // negócio). negocio_id aqui é só referência histórica, sem FK, porque o
  // negócio registrado pode não existir mais.
  `CREATE TABLE IF NOT EXISTS auditoria_admin (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    acao TEXT NOT NULL, negocio_id INTEGER, slug TEXT NOT NULL DEFAULT '',
    nome TEXT NOT NULL DEFAULT '', detalhes TEXT NOT NULL DEFAULT '{}',
    criado INTEGER NOT NULL)`
];

let pronto = null;
export function prepararBanco(env) {
  if (!env.BANCO) throw new Error("Binding BANCO (D1) não configurado.");
  if (!pronto) {
    pronto = (async () => {
      await env.BANCO.batch(DDL.map((sql) => env.BANCO.prepare(sql)));
      // Migração do login: versões antigas só tinham e-mail obrigatório.
      // O login do dono pode ser usuário simples (sem @) ou e-mail; os dois
      // são únicos no sistema inteiro para nunca haver ambiguidade.
      const { results: colunasNeg } = await env.BANCO.prepare("PRAGMA table_info(negocios)").all();
      for (const col of ["categoria", "textos"]) {
        if (!colunasNeg.find((c) => c.name === col)) {
          await env.BANCO.prepare(
            `ALTER TABLE negocios ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`).run();
        }
      }
      const { results: colunas } = await env.BANCO.prepare("PRAGMA table_info(usuarios)").all();
      const usuario = colunas.find((c) => c.name === "usuario");
      const email = colunas.find((c) => c.name === "email");
      if (!usuario || (email && Number(email.notnull) === 1)) {
        await env.BANCO.batch([
          env.BANCO.prepare(`CREATE TABLE usuarios_nova (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            negocio_id INTEGER REFERENCES negocios(id),
            nome TEXT NOT NULL DEFAULT '', usuario TEXT UNIQUE, email TEXT UNIQUE,
            senha_hash TEXT NOT NULL, papel TEXT NOT NULL DEFAULT 'dono',
            ativo INTEGER NOT NULL DEFAULT 1, criado INTEGER NOT NULL)`),
          env.BANCO.prepare(`INSERT INTO usuarios_nova
            (id, negocio_id, nome, usuario, email, senha_hash, papel, ativo, criado)
            SELECT id, negocio_id, nome, ${usuario ? "usuario" : "NULL"}, email,
                   senha_hash, papel, ativo, criado FROM usuarios`),
          env.BANCO.prepare("DROP TABLE usuarios"),
          env.BANCO.prepare("ALTER TABLE usuarios_nova RENAME TO usuarios")
        ]);
      }
    })().catch((e) => { pronto = null; throw e; });
  }
  return pronto.then(() => env.BANCO);
}
// Só para testes: cada teste usa um banco novo em memória.
export function _reiniciarBanco() { pronto = null; }

function exigirId(negocioId) {
  const id = Number(negocioId);
  if (!Number.isInteger(id) || id <= 0) throw new Error("Acesso sem negocio_id: recusado pela porta única.");
  return id;
}

// Acesso etiquetado: tudo aqui filtra por negocio_id, sempre.
export class Acesso {
  constructor(db, negocioId) { this.db = db; this.nid = exigirId(negocioId); }

  async negocio() {
    return this.db.prepare("SELECT * FROM negocios WHERE id = ?").bind(this.nid).first();
  }
  async config(chave) {
    const r = await this.db.prepare("SELECT valor FROM configuracoes WHERE negocio_id = ? AND chave = ?")
      .bind(this.nid, chave).first();
    if (!r) return null;
    try { return JSON.parse(r.valor); } catch { return null; }
  }
  async gravarConfig(chave, valor) {
    await this.db.prepare(
      `INSERT INTO configuracoes (negocio_id, chave, valor, atualizado) VALUES (?, ?, ?, ?)
       ON CONFLICT(negocio_id, chave) DO UPDATE SET valor = excluded.valor, atualizado = excluded.atualizado`
    ).bind(this.nid, chave, JSON.stringify(valor), Date.now()).run();
  }

  // ---- pedidos ----
  async pedidosQuadro(hoje) {
    const { results } = await this.db.prepare(
      `SELECT *, CASE WHEN length(fone) >= 10 THEN
         (SELECT COUNT(*) FROM pedidos q WHERE q.negocio_id = pedidos.negocio_id
            AND q.fone = pedidos.fone AND q.status != 'cancelado' AND q.criado <= pedidos.criado)
       ELSE 0 END AS vez
       FROM pedidos WHERE negocio_id = ?
         AND (status IN ('novo','preparo','pronto') OR atualizado >= ?)
       ORDER BY criado`
    ).bind(this.nid, hoje).all();
    return results;
  }
  async pedidoPorId(id) {
    return this.db.prepare("SELECT * FROM pedidos WHERE negocio_id = ? AND id = ?")
      .bind(this.nid, Number(id)).first();
  }
  async pedidoPorCodigoChave(codigo, chave) {
    return this.db.prepare("SELECT * FROM pedidos WHERE negocio_id = ? AND codigo = ? AND chave = ?")
      .bind(this.nid, codigo, chave).first();
  }
  async pedidoDoSite(codigo, ip) {
    return this.db.prepare(
      "SELECT id, itens FROM pedidos WHERE negocio_id = ? AND codigo = ? AND origem = 'site' AND ip = ? AND status = 'novo'"
    ).bind(this.nid, codigo, ip).first();
  }
  async pedidosRecentesDoIp(ip, desde) {
    return this.db.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE negocio_id = ? AND ip = ? AND criado > ?")
      .bind(this.nid, ip, desde).first("n");
  }
  async inserirPedidoSite(v) {
    await this.db.prepare(
      `INSERT INTO pedidos (negocio_id, codigo, origem, status, cliente, modo, endereco, pagamento, troco, obs,
         itens, total, consultar, ip, criado, atualizado, telefone, mesa, taxa, km, chave, fone, bairro, lat, lon)
       VALUES (?, ?, 'site', 'novo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(negocio_id, codigo) DO UPDATE SET cliente=excluded.cliente, telefone=excluded.telefone,
         modo=excluded.modo, endereco=excluded.endereco, pagamento=excluded.pagamento, troco=excluded.troco,
         obs=excluded.obs, itens=excluded.itens, total=excluded.total, consultar=excluded.consultar,
         taxa=excluded.taxa, km=excluded.km, fone=excluded.fone, bairro=excluded.bairro,
         lat=excluded.lat, lon=excluded.lon, atualizado=excluded.atualizado
       WHERE pedidos.status = 'novo' AND pedidos.origem = 'site' AND pedidos.ip = excluded.ip`
    ).bind(this.nid, v.codigo, v.cliente, v.modo, v.endereco, v.pagamento, v.troco, v.obs,
      JSON.stringify(v.itens), v.total, v.consultar, v.ip, v.agora, v.agora, v.telefone,
      v.taxa, v.km, v.chave, v.fone, v.bairro, v.lat, v.lon).run();
  }
  async inserirPedidoManual(v) {
    return this.db.prepare(
      `INSERT INTO pedidos (negocio_id, codigo, origem, status, cliente, modo, endereco, pagamento, troco, obs,
         itens, total, consultar, ip, criado, atualizado, telefone, mesa, taxa, km, chave, fone, bairro, lat, lon)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    ).bind(this.nid, v.codigo, v.origem, v.status, v.cliente, v.modo, v.endereco, v.pagamento, v.troco, v.obs,
      JSON.stringify(v.itens), v.total, v.consultar, v.agora, v.agora, v.telefone, v.mesa,
      v.taxa, v.km, v.chave, v.fone, v.bairro, v.lat, v.lon).first();
  }
  async atualizarPedido(id, sets, vals) {
    // sets são nomes de coluna de uma lista fechada do chamador, nunca texto do usuário.
    return this.db.prepare(
      `UPDATE pedidos SET ${sets.join(", ")} WHERE negocio_id = ? AND id = ? RETURNING *`
    ).bind(...vals, this.nid, Number(id)).first();
  }
  async pedidosCozinha(desde) {
    const { results } = await this.db.prepare(
      `SELECT * FROM pedidos WHERE negocio_id = ?
         AND (status IN ('novo','preparo') OR (status = 'pronto' AND saiu IS NULL AND atualizado > ?))
       ORDER BY criado`
    ).bind(this.nid, desde).all();
    return results;
  }
  async pedidosEntrega(hoje) {
    const { results } = await this.db.prepare(
      `SELECT * FROM pedidos WHERE negocio_id = ? AND modo = 'Entrega'
         AND (status IN ('novo','preparo','pronto') OR atualizado >= ?) ORDER BY criado`
    ).bind(this.nid, hoje).all();
    return results;
  }
  // set/onde são trechos fechados do chamador (ações saiu/entregue/voltar),
  // com ?1 = agora. A etiqueta negocio_id entra aqui, como em tudo.
  async acaoMotoboy(id, set, onde, agora) {
    return this.db.prepare(
      `UPDATE pedidos SET ${set}, atualizado = ?1
       WHERE negocio_id = ?2 AND id = ?3 AND modo = 'Entrega' AND ${onde}
       RETURNING id, status, saiu, atualizado, fone, cliente, telefone, codigo, total`
    ).bind(agora, this.nid, Number(id)).first();
  }
  async relatorio(de, ate) {
    const { results } = await this.db.prepare(
      `SELECT codigo, origem, status, cliente, modo, pagamento, itens, total, consultar, taxa, km, bairro, fone, criado, atualizado, saiu
       FROM pedidos WHERE negocio_id = ? AND criado >= ? AND criado < ? ORDER BY criado`
    ).bind(this.nid, de, ate).all();
    return results;
  }
  async clientePorFone(fone) {
    const r = await this.db.prepare(
      `SELECT COUNT(*) AS pedidos, COALESCE(SUM(total),0) AS gasto, MAX(criado) AS ultimo
       FROM pedidos WHERE negocio_id = ? AND fone = ? AND status != 'cancelado'`
    ).bind(this.nid, fone).first();
    if (!r || !r.pedidos) return null;
    const u = await this.db.prepare(
      `SELECT cliente FROM pedidos WHERE negocio_id = ? AND fone = ? AND status != 'cancelado' ORDER BY criado DESC LIMIT 1`
    ).bind(this.nid, fone).first();
    const e = await this.db.prepare(
      `SELECT endereco FROM pedidos WHERE negocio_id = ? AND fone = ? AND status != 'cancelado'
         AND modo = 'Entrega' AND endereco != '' ORDER BY criado DESC LIMIT 1`
    ).bind(this.nid, fone).first();
    return { nome: (u && u.cliente) || "", endereco: e ? e.endereco : "", pedidos: r.pedidos,
             gasto: Math.round(r.gasto * 100) / 100, ultimo: r.ultimo };
  }
  async filaCozinha(antesDe) {
    const r = await this.db.prepare(
      `SELECT COUNT(*) AS n FROM pedidos WHERE negocio_id = ? AND status IN ('novo','preparo')
         ${antesDe ? "AND criado < ?" : ""}`
    ).bind(...(antesDe ? [this.nid, antesDe] : [this.nid])).first();
    return r ? r.n : 0;
  }
  async zerarPedidos() {
    const { results } = await this.db.prepare("SELECT * FROM pedidos WHERE negocio_id = ?").bind(this.nid).all();
    if (results.length) await this.gravarConfig("pedidos-zerados", { quando: Date.now(), pedidos: results });
    await this.db.prepare("DELETE FROM cozinha_itens WHERE negocio_id = ?").bind(this.nid).run();
    await this.db.prepare("DELETE FROM pedidos WHERE negocio_id = ?").bind(this.nid).run();
    return results.length;
  }

  // ---- cozinha ----
  async marcasCozinha(pedidoIds) {
    if (!pedidoIds.length) return {};
    const marcas = pedidoIds.map(() => "?").join(",");
    const { results } = await this.db.prepare(
      `SELECT pedido_id, indice, pronto FROM cozinha_itens WHERE negocio_id = ? AND pedido_id IN (${marcas})`
    ).bind(this.nid, ...pedidoIds).all();
    const mapa = {};
    for (const r of results) { (mapa[r.pedido_id] = mapa[r.pedido_id] || {})[r.indice] = !!r.pronto; }
    return mapa;
  }
  async marcarItem(pedidoId, indice, pronto) {
    await this.db.prepare(
      `INSERT INTO cozinha_itens (negocio_id, pedido_id, indice, pronto, atualizado) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(negocio_id, pedido_id, indice) DO UPDATE SET pronto = excluded.pronto, atualizado = excluded.atualizado`
    ).bind(this.nid, Number(pedidoId), Number(indice), pronto ? 1 : 0, Date.now()).run();
  }
  async limparMarcas(pedidoId) {
    if (pedidoId == null) {
      await this.db.prepare("DELETE FROM cozinha_itens WHERE negocio_id = ?").bind(this.nid).run();
    } else {
      await this.db.prepare("DELETE FROM cozinha_itens WHERE negocio_id = ? AND pedido_id = ?")
        .bind(this.nid, Number(pedidoId)).run();
    }
  }

  // ---- fidelidade ----
  async clienteFidelidadePorFone(fone) {
    return this.db.prepare("SELECT * FROM fidelidade_clientes WHERE negocio_id = ? AND fone = ?")
      .bind(this.nid, fone).first();
  }
  async clienteFidelidadePorCodigo(codigo, chave) {
    return this.db.prepare("SELECT * FROM fidelidade_clientes WHERE negocio_id = ? AND codigo = ? AND chave = ?")
      .bind(this.nid, codigo, chave).first();
  }
  async criarClienteFidelidade(v) {
    return this.db.prepare(
      `INSERT INTO fidelidade_clientes (negocio_id, codigo, chave, nome, telefone, fone, criado, atualizado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    ).bind(this.nid, v.codigo, v.chave, v.nome, v.telefone, v.fone, v.agora, v.agora).first();
  }
  async atualizarClienteFidelidade(id, nome, telefone) {
    await this.db.prepare(
      "UPDATE fidelidade_clientes SET nome = ?, telefone = ?, atualizado = ? WHERE negocio_id = ? AND id = ?"
    ).bind(nome, telefone, Date.now(), this.nid, Number(id)).run();
  }
  async saldoSelos(clienteId) {
    const r = await this.db.prepare(
      "SELECT COALESCE(SUM(quantidade),0) AS n FROM fidelidade_selos WHERE negocio_id = ? AND cliente_id = ?"
    ).bind(this.nid, Number(clienteId)).first();
    return r ? r.n : 0;
  }
  async lancarSelo(clienteId, pedidoId, tipo, quantidade, motivo) {
    await this.db.prepare(
      `INSERT OR IGNORE INTO fidelidade_selos (negocio_id, cliente_id, pedido_id, tipo, quantidade, motivo, criado)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(this.nid, Number(clienteId), pedidoId == null ? null : Number(pedidoId), tipo, quantidade, motivo || "", Date.now()).run();
  }
  async seloDoPedidoExiste(pedidoId, tipo) {
    const r = await this.db.prepare(
      "SELECT id FROM fidelidade_selos WHERE negocio_id = ? AND pedido_id = ? AND tipo = ?"
    ).bind(this.nid, Number(pedidoId), tipo).first();
    return !!r;
  }
  async premiosDoCliente(clienteId) {
    const { results } = await this.db.prepare(
      "SELECT * FROM fidelidade_premios WHERE negocio_id = ? AND cliente_id = ? ORDER BY criado DESC"
    ).bind(this.nid, Number(clienteId)).all();
    return results;
  }
  async criarPremio(clienteId, codigo, premio) {
    return this.db.prepare(
      `INSERT INTO fidelidade_premios (negocio_id, cliente_id, codigo, premio, status, criado)
       VALUES (?, ?, ?, ?, 'disponivel', ?) RETURNING *`
    ).bind(this.nid, Number(clienteId), codigo, premio, Date.now()).first();
  }
  async premioPorCodigo(codigo) {
    return this.db.prepare("SELECT * FROM fidelidade_premios WHERE negocio_id = ? AND codigo = ?")
      .bind(this.nid, codigo).first();
  }
  async resgatarPremio(id) {
    return this.db.prepare(
      `UPDATE fidelidade_premios SET status = 'resgatado', resgatado = ?
       WHERE negocio_id = ? AND id = ? AND status = 'disponivel' RETURNING *`
    ).bind(Date.now(), this.nid, Number(id)).first();
  }
  async listarClientesFidelidade(busca) {
    const q = "%" + String(busca || "").replace(/[%_]/g, "") + "%";
    const { results } = await this.db.prepare(
      `SELECT c.*, COALESCE((SELECT SUM(quantidade) FROM fidelidade_selos s
          WHERE s.negocio_id = c.negocio_id AND s.cliente_id = c.id), 0) AS selos
       FROM fidelidade_clientes c
       WHERE c.negocio_id = ? AND (? = '%%' OR c.nome LIKE ? OR c.fone LIKE ? OR c.codigo LIKE ?)
       ORDER BY c.atualizado DESC LIMIT 200`
    ).bind(this.nid, q, q, q, q).all();
    return results;
  }
  async reemitirChaveFidelidade(codigo, chaveNova) {
    const r = await this.db.prepare(
      "UPDATE fidelidade_clientes SET chave = ?, atualizado = ? WHERE negocio_id = ? AND codigo = ? RETURNING codigo"
    ).bind(chaveNova, Date.now(), this.nid, codigo).first();
    return r || null;
  }

  // ---- fotos ----
  async gravarFoto(id, tipo, dados) {
    await this.db.prepare(
      "INSERT INTO fotos (id, negocio_id, tipo, dados, criado) VALUES (?, ?, ?, ?, ?)"
    ).bind(id, this.nid, tipo, dados, Date.now()).run();
  }
  async foto(id) {
    return this.db.prepare("SELECT tipo, dados FROM fotos WHERE negocio_id = ? AND id = ?")
      .bind(this.nid, id).first();
  }
}

// Administração do produto (só o Isaque): enxerga todos os negócios,
// mas nunca é usada pelas rotas de negócio.
export class Administracao {
  constructor(db) { this.db = db; }
  async negocioPorSlug(slug) {
    return this.db.prepare("SELECT * FROM negocios WHERE slug = ?").bind(slug).first();
  }
  // Link antigo de acompanhamento (/pedido/#CODIGO.chave, sem slug):
  // código+chave juntos identificam o pedido e o negócio dono dele.
  async negocioDoPedido(codigo, chave) {
    return this.db.prepare(
      `SELECT n.* FROM pedidos p JOIN negocios n ON n.id = p.negocio_id
        WHERE p.codigo = ? AND p.chave = ? LIMIT 1`
    ).bind(codigo, chave).first();
  }
  // Link antigo do cartão (/fidelidade/#CODIGO.chave, sem slug).
  async negocioDoCartao(codigo, chave) {
    return this.db.prepare(
      `SELECT n.* FROM fidelidade_clientes c JOIN negocios n ON n.id = c.negocio_id
        WHERE c.codigo = ? AND c.chave = ? LIMIT 1`
    ).bind(codigo, chave).first();
  }
  async listarNegócios() {
    const { results } = await this.db.prepare(
      `SELECT r.*,
         (SELECT COUNT(*) FROM pedidos p WHERE p.negocio_id = r.id) AS total_pedidos,
         (SELECT COUNT(*) FROM pedidos p WHERE p.negocio_id = r.id AND p.criado > ?) AS pedidos_30d,
         (SELECT u.usuario FROM usuarios u WHERE u.negocio_id = r.id AND u.papel = 'dono' ORDER BY u.id LIMIT 1) AS dono_usuario,
         (SELECT u.email FROM usuarios u WHERE u.negocio_id = r.id AND u.papel = 'dono' ORDER BY u.id LIMIT 1) AS dono_email
       FROM negocios r ORDER BY r.criado`
    ).bind(Date.now() - 30 * 864e5).all();
    return results;
  }
  async criarNegocio(v) {
    return this.db.prepare(
      `INSERT INTO negocios (slug, nome, nome_curto, cidade, endereco, whatsapp, telefone_exibicao,
         instagram, logo, hero, hero_alt, cores, horario, entrega, padroes, wallet, status, plano, criado,
         categoria, textos)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ativo', ?, ?, ?, ?) RETURNING *`
    ).bind(v.slug, v.nome, v.nomeCurto, v.cidade, JSON.stringify(v.endereco), v.whatsapp, v.telefoneExibicao,
      v.instagram, v.logo, v.hero, v.heroAlt, JSON.stringify(v.cores), JSON.stringify(v.horario),
      JSON.stringify(v.entrega), JSON.stringify(v.padroes), JSON.stringify(v.wallet), v.plano || "", Date.now(),
      v.categoria || "", v.textos ? JSON.stringify(v.textos) : "").first();
  }
  async atualizarNegocio(id, sets, vals) {
    return this.db.prepare(`UPDATE negocios SET ${sets.join(", ")} WHERE id = ? RETURNING *`)
      .bind(...vals, Number(id)).first();
  }
  async usuarioPorEmail(email) {
    return this.usuarioPorLogin(email);
  }
  async usuarioPorLogin(login) {
    const valor = String(login || "").trim().toLowerCase();
    return this.db.prepare("SELECT * FROM usuarios WHERE usuario = ? OR email = ?")
      .bind(valor, valor).first();
  }
  async usuarioPorId(id) {
    return this.db.prepare("SELECT * FROM usuarios WHERE id = ?").bind(Number(id)).first();
  }
  async criarUsuario(negocioId, nome, login, senhaHash, papel, emailOpcional) {
    const valor = String(login || "").trim().toLowerCase();
    const usuario = valor.includes("@") ? null : valor;
    // E-mail é opcional no começo (recuperação/avisos/cobrança futuros);
    // se o próprio login já é e-mail, ele ocupa esse papel.
    const email = String(emailOpcional || "").trim().toLowerCase() ||
      (valor.includes("@") ? valor : null);
    return this.db.prepare(
      `INSERT INTO usuarios (negocio_id, nome, usuario, email, senha_hash, papel, ativo, criado)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?) RETURNING id, negocio_id, nome, usuario, email, papel`
    ).bind(negocioId, nome, usuario, email, senhaHash, papel, Date.now()).first();
  }
  async trocarLoginUsuario(id, login, emailOpcional) {
    const atual = await this.usuarioPorId(id);
    const valor = String(login || "").trim().toLowerCase();
    let usuario = atual ? atual.usuario : null;
    let email = atual ? atual.email : null;
    if (valor) {
      if (valor.includes("@")) { usuario = null; email = valor; }
      else usuario = valor;
    }
    if (emailOpcional != null && String(emailOpcional).trim() !== "") {
      email = String(emailOpcional).trim().toLowerCase();
    }
    await this.db.prepare("UPDATE usuarios SET usuario = ?, email = ? WHERE id = ?")
      .bind(usuario, email, Number(id)).run();
  }
  async trocarSenhaUsuario(id, senhaHash) {
    await this.db.prepare("UPDATE usuarios SET senha_hash = ? WHERE id = ?").bind(senhaHash, Number(id)).run();
  }
  async donoDoNegocio(negocioId) {
    return this.db.prepare(
      "SELECT * FROM usuarios WHERE negocio_id = ? AND papel = 'dono' ORDER BY id LIMIT 1"
    ).bind(Number(negocioId)).first();
  }
  async negocioPorId(id) {
    return this.db.prepare("SELECT * FROM negocios WHERE id = ?").bind(Number(id)).first();
  }
  // Exclusão definitiva de um negócio e de TUDO que tem a etiqueta dele:
  // pedidos, itens de cozinha, clientes/selos/prêmios de fidelidade, fotos,
  // configurações (cardápio, ajustes, chave do motoboy) e usuários do
  // negócio. O administrador (negocio_id NULL) e os outros negócios não são
  // tocados. Vai num batch só: no D1, batch é transacional — ou apaga tudo,
  // ou não apaga nada. A auditoria entra no mesmo batch.
  async excluirNegocio(id) {
    const nid = exigirId(id);
    const negocio = await this.negocioPorId(nid);
    if (!negocio) return null;
    const tabelas = ["pedidos", "cozinha_itens", "fidelidade_clientes",
      "fidelidade_selos", "fidelidade_premios", "fotos", "configuracoes", "usuarios"];
    const apagados = {};
    for (const t of tabelas) {
      apagados[t] = await this.db.prepare(
        `SELECT COUNT(*) AS n FROM ${t} WHERE negocio_id = ?`).bind(nid).first("n");
    }
    const apagar = (t) => this.db.prepare(`DELETE FROM ${t} WHERE negocio_id = ?`).bind(nid);
    await this.db.batch([
      this.db.prepare(
        `INSERT INTO auditoria_admin (acao, negocio_id, slug, nome, detalhes, criado)
         VALUES ('excluir-negocio', ?, ?, ?, ?, ?)`
      ).bind(nid, negocio.slug, negocio.nome, JSON.stringify(apagados), Date.now()),
      apagar("fidelidade_selos"),
      apagar("fidelidade_premios"),
      apagar("fidelidade_clientes"),
      apagar("cozinha_itens"),
      apagar("pedidos"),
      apagar("fotos"),
      apagar("configuracoes"),
      apagar("usuarios"),
      this.db.prepare("DELETE FROM negocios WHERE id = ?").bind(nid)
    ]);
    return { negocio: { id: negocio.id, slug: negocio.slug, nome: negocio.nome }, apagados };
  }
}

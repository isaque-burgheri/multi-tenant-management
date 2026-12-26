// Adaptador local: imita a interface do D1 (prepare/bind/first/all/run/batch)
// usando o SQLite embutido do Node. Serve para rodar e testar sem Cloudflare.
import { DatabaseSync } from "node:sqlite";

class Consulta {
  constructor(db, sql, valores = []) { this.db = db; this.sql = sql; this.valores = valores; }
  bind(...valores) { return new Consulta(this.db, this.sql, valores); }
  _stmt() { return this.db.prepare(this.sql); }
  async first(coluna) {
    const linha = this._stmt().get(...this.valores);
    if (!linha) return null;
    return coluna ? linha[coluna] : linha;
  }
  async all() { return { results: this._stmt().all(...this.valores) }; }
  async run() { const r = this._stmt().run(...this.valores); return { success: true, meta: { changes: Number(r.changes) } }; }
}

export function bancoLocal(caminho = ":memory:") {
  const db = new DatabaseSync(caminho);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  return {
    prepare: (sql) => new Consulta(db, sql),
    // Igual ao D1: batch é transacional (tudo ou nada).
    batch: async (consultas) => {
      db.exec("BEGIN");
      try {
        const saida = [];
        for (const c of consultas) saida.push(await c.run());
        db.exec("COMMIT");
        return saida;
      } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
    _db: db
  };
}

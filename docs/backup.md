# Backup do D1 — rotina no plano gratuito

> Escrito em 26/12/2026. **Nenhum backup de produção foi executado** nesta
> rodada (o D1 `multi-tenant-management` ainda nem foi criado — ver
> `wrangler.toml`). O script está pronto e testado em `--dry-run`.

Com vários negócios num banco só, backup deixa de ser opcional: perder o D1
é perder pedidos, clientes e selos de todo mundo ao mesmo tempo. A rotina
abaixo custa R$ 0 no plano gratuito e tem duas camadas que se completam.

## As duas camadas

### 1. Time Travel do D1 (automático, já vem ligado)

- É o "voltar no tempo" do D1: restaura o banco inteiro para qualquer
  minuto dentro da janela de retenção — **7 dias no plano gratuito**
  (Workers Free), 30 dias no pago. Sem configurar nada e sem custo extra.
- Serve para o acidente recente: migração errada, `DELETE`/`UPDATE` sem
  `WHERE`, exclusão indevida percebida em até uma semana.
- Limites honestos:
  - Restaura **o banco inteiro** (todos os negócios juntos), no lugar do
    atual — o que foi escrito depois do ponto escolhido some. Não recupera
    "só um restaurante" nem "só uma tabela".
  - Passou de 7 dias, acabou: não é arquivo seu, não sai da Cloudflare, não
    protege contra perder a conta.
  - Restaurar também pode ser desfeito dentro da janela (o comando mostra o
    bookmark para voltar). Limite de 10 restaurações a cada 10 minutos por
    banco — de sobra para emergência.

Comandos (só em emergência, com calma):

```
npx wrangler d1 time-travel info multi-tenant-management
npx wrangler d1 time-travel restore multi-tenant-management --timestamp=2026-12-26T12:00:00Z
```

Antes de restaurar: exporte o estado atual (camada 2), mesmo quebrado —
é o caminho de volta se a restauração piorar as coisas.

### 2. Exportação SQL periódica (arquivo seu, fora da Cloudflare)

- `wrangler d1 export --remote` gera um `.sql` completo (estrutura + dados)
  que pode ser importado de volta com `wrangler d1 execute --remote --file=`.
- É a cópia que sobrevive a passar dos 7 dias, a perder a conta Cloudflare e
  a precisar reconstruir o banco em outro lugar.
- Cuidados:
  - **Durante a exportação o banco fica bloqueado** para outras consultas.
    Em banco pequeno são segundos; rode em horário de pouco movimento
    (ex.: madrugada ou antes de abrir).
  - Exportação não é suportada para tabelas virtuais (FTS5 etc.) — este
    sistema não usa nenhuma, então está tudo bem; se um dia usar, rever.
  - O arquivo contém **dados pessoais** (nome, telefone, endereço de
    clientes de todos os negócios). Trate como senha: pasta privada, fora do
    Git, cópia em nuvem privada/criptografada. Nunca anexar em e-mail comum
    nem subir em repositório.

## Script pronto: `scripts/backup-d1.mjs`

Exporta o D1 `multi-tenant-management` para arquivo local datado
(`backups/multi-tenant-management-AAAA-MM-DD_HHMM.sql`, horário de São
Paulo), confere se o arquivo parece um dump válido, grava o SHA-256 ao lado
(`.sql.sha256`) e mantém só os N backups mais novos (padrão 30).

```
node scripts/backup-d1.mjs --dry-run     # só mostra o comando, não executa
node scripts/backup-d1.mjs               # exporta de produção de verdade
node scripts/backup-d1.mjs --saida-dir D:/backups-privados --manter 30
node scripts/backup-d1.mjs --local       # banco local de dev (para testar)
```

Pré-requisitos para rodar de verdade: D1 criado, `wrangler` logado na conta
certa (`npx wrangler whoami` — no seu Windows, `npx.cmd`). O script usa o
wrangler local do projeto se existir; senão, `npx`/`npx.cmd`.

A pasta `backups/` padrão fica dentro do projeto só por conveniência de
teste: **em uso real, aponte `--saida-dir` para fora do repositório** (e
confirme que `backups/` está no `.gitignore` antes de qualquer commit).

## Rotina sugerida (plano gratuito)

| Quando | O quê |
|---|---|
| Toda semana (ex.: segunda de manhã, antes de abrir) | `node scripts/backup-d1.mjs` + copiar o `.sql` para a nuvem privada |
| Antes de qualquer mudança de estrutura/migração | Backup extra, na hora |
| Antes de restaurar Time Travel | Exportar o estado atual primeiro |
| Uma vez por mês | Teste de restauração (abaixo) |
| Ao entrar o 3º negócio pagante | Revisar: automatizar (agendador do Windows rodando o script) e avaliar plano pago (Time Travel de 30 dias) |

Automatização futura, quando fizer sentido: Agendador de Tarefas do Windows
rodando o script no seu PC, ou um Worker com cron exportando para R2 via API
(a própria Cloudflare documenta esse caminho para guardar além da janela do
Time Travel). Para o começo, semanal manual com lembrete é suficiente e
simples — o importante é **fazer** e ter cópia fora da máquina.

Retenção sugerida: 30 diários/semanais no disco + 1 por mês guardado por
pelo menos 6 meses na nuvem privada.

## Teste de restauração sugerido (fazer 1× por mês e antes do 3º cliente)

Backup que nunca foi restaurado é só esperança. O teste **não toca em
produção**: cria um D1 descartável, importa o backup nele e confere.

1. Gere um backup fresco: `node scripts/backup-d1.mjs`
2. Crie um banco de teste (conta no plano gratuito permite até 10 D1):
   ```
   npx wrangler d1 create multi-tenant-restauracao-teste
   ```
3. Importe o backup nele:
   ```
   npx wrangler d1 execute multi-tenant-restauracao-teste --remote --file=backups/multi-tenant-management-AAAA-MM-DD_HHMM.sql
   ```
4. Confira contagens básicas e compare com produção (só leitura):
   ```
   npx wrangler d1 execute multi-tenant-restauracao-teste --remote --command "SELECT (SELECT COUNT(*) FROM negocios) AS negocios, (SELECT COUNT(*) FROM pedidos) AS pedidos, (SELECT COUNT(*) FROM fidelidade_clientes) AS clientes_fidelidade, (SELECT COALESCE(SUM(quantidade),0) FROM fidelidade_selos) AS selos"
   ```
   Os números têm que bater com o momento do backup (diferença pequena é ok
   se pedidos entraram depois da exportação; diferença grande é problema).
5. Apague o banco de teste para não gastar o limite de 10:
   ```
   npx wrangler d1 delete multi-tenant-restauracao-teste
   ```
6. Anote a data do teste (ex.: neste arquivo ou no painel de admin, um dia).
   Se falhar, o backup não vale — investigar antes de precisar dele.

Alternativa sem gastar D1 remoto: importar num SQLite local
(`sqlite3 teste.db < backup.sql`, se tiver o sqlite3 instalado) e rodar as
mesmas contagens. Serve para validar o arquivo; o teste no D1 descartável
valida também o caminho real de importação.

## Se o pior acontecer (resumo de emergência)

1. **Erro recente (< 7 dias), banco inteiro**: Time Travel para o minuto
   antes do erro — depois de exportar o estado atual.
2. **Banco perdido/conta perdida/erro antigo**: criar D1 novo, importar o
   `.sql` mais recente, trocar o `database_id` no `wrangler.toml`, redeploy.
   Perde-se só o que entrou depois do último backup — por isso a rotina
   semanal é o teto de perda aceitável; se um dia não for, encurtar o
   intervalo ou automatizar.
3. Avisar os negócios afetados com o que se perdeu e o que voltou. Saldo de
   fidelidade pode ser reconstruído/ajustado pelo painel se necessário.

## Fontes (Cloudflare, consultadas em 26/12/2026)

- Time Travel e backups (7 dias free / 30 pago, restaurar, exportar p/ R2):
  https://developers.cloudflare.com/d1/reference/time-travel/
- Limites do D1 (Time Travel, 10 bancos no free, 500 MB/banco no free):
  https://developers.cloudflare.com:2096/d1/platform/limits/
- Importar/exportar dados (`d1 export --remote`, `d1 execute --file`,
  bloqueio durante export, tabelas virtuais):
  https://developers.cloudflare.com/d1/best-practices/import-export-data

# Google Wallet multi-cliente — desenho e passo a passo

> Pesquisa feita em 26/12/2026 na documentação oficial do Google Wallet.
> **Nada foi alterado em produção.** Hoje a rota `POST /api/<slug>/fidelidade/wallet`
> responde 501 e o cartão web funciona para todos. Este documento é o plano
> da Fase 5 para ligar a Wallet quando você aprovar.

## Conclusão curta

**Sim, um emissor único seu pode atender vários negócios de terceiros.**
O Google chama isso de **agregador** (*aggregator*): alguém que emite passes
em nome de outros. A condição é ter autorização de cada negócio para usar
nome/logo dele e responder perante o Google pelo conteúdo emitido. Não é
preciso um emissor (nem um processo de aprovação) por restaurante: aprova
uma vez o seu emissor e cada negócio novo entra só com uma *classe* nova
criada pela API, em minutos, sem falar com o Google.

Condições práticas:

1. **Autorização de cada negócio** para usar nome, logo e cores no cartão
   (um "ok" registrado do dono basta no começo; o ideal é estar no contrato/
   termo de adesão do produto).
2. **Você é o responsável** perante o Google: se um negócio sair ou o cartão
   ficar desatualizado/errado, quem responde é o seu emissor. Por isso o
   desenho abaixo mantém o saldo sempre sincronizado a partir do D1 (fonte
   da verdade) e permite desligar a classe de um negócio pausado.
3. **Aprovação de publicação uma única vez** (sair do modo demo). Enquanto
   não aprova, só contas de teste/Admin/Developer salvam o cartão, com o
   selo "[TEST ONLY]" no título.
4. Seguir a **Acceptable Use Policy** e as regras de marca do botão
   "Salvar no Google Wallet" (usar o botão/texto oficiais, sem inventar).

## Como o Google organiza (o modelo)

- **Pass Issuer (emissor)**: quem emite. No nosso caso, você (o produto).
  Tem um **Issuer ID** numérico. Os passes "pertencem" ao emissor, que pode
  criar, emitir e atualizar. A documentação diz explicitamente que emissores
  podem ser desenvolvedores, empresas **ou agregadores que criam e emitem
  passes em nome de outros** (ex.: empresa que faz cupons para varejistas).
- **Passes Class (classe)**: o molde compartilhado — nome do programa, logo,
  cor de fundo, textos, links. **Um emissor pode criar várias classes**, cada
  uma com seu visual. Para nós: **uma `loyaltyClass` por negócio**.
- **Passes Object (objeto)**: o cartão de uma pessoa — código, saldo de
  selos, estado. **Um `loyaltyObject` por cliente de fidelidade** de cada
  negócio.
- **Conta de serviço** (Google Cloud): a identidade que chama a API REST
  (`walletobjects.googleapis.com`), com chave JSON guardada como segredo.
  Precisa ser convidada como **Developer** no emissor, no Google Pay &
  Wallet Console — são dois consoles diferentes que precisam ser ligados.

Fontes oficiais:

- Conceitos (emissor/agregador, classe, objeto, demo, publicação):
  https://developers.google.com/wallet/retail/offers/resources/terminology
  e https://developers.google.com/wallet/retail/loyalty-cards/resources/terminology
- Criar classes/objetos (REST `POST /walletobjects/v1/loyaltyClass`):
  https://developers.google.cn/wallet/retail/loyalty-cards/use-cases/create?hl=en
- Campos da `loyaltyClass` (`programName`, `programLogo`, `issuerName`,
  `hexBackgroundColor`, `reviewStatus`…):
  https://developers.google.com/wallet/reference/rest/v1/loyaltyclass
- Credenciais da API (ativar API, conta de serviço, convidar como Developer):
  https://developers.google.com/wallet/retail/loyalty-cards/getting-started/auth/rest
- Pedir acesso de publicação (sair do demo):
  https://developers.google.com/wallet/retail/loyalty-cards/getting-started/request-publishing-access
- Termos de uso — cláusula **Aggregators** (autorização de terceiros e
  responsabilidade pelo conteúdo):
  https://developers.google.com/wallet/retail/loyalty-cards/resources/terms-of-service
- JWT "salvar no Wallet":
  https://developers.google.com/wallet/retail/loyalty-cards/use-cases/jwt
- Mensagens com notificação (máx. 3 por passe a cada 24 h):
  https://developers.google.com/wallet/generic/use-cases/trigger-push-notifications

### Limites que importam para nós

- Não há, na documentação pública consultada, um teto baixo de classes ou
  objetos por emissor que atrapalhe dezenas/centenas de negócios pequenos;
  o desenho classe-por-negócio + objeto-por-cliente é o uso normal da API.
  (Se um dia o volume crescer muito, cota de API se pede ao Google.)
- Mensagem que dispara notificação (`TEXT_AND_NOTIFY`): **máximo 3 por
  passe em 24 h** — não usar para cada selo; selo só atualiza o saldo em
  silêncio (PATCH do objeto), notificação só para prêmio liberado, se um dia.
- Classe/objeto **não se apagam** de verdade no Google: desliga-se o objeto
  (`state: INACTIVE`) e para de emitir. Por isso os IDs abaixo são estáveis
  e versionáveis (`_v2` se um dia precisar recomeçar uma classe).
- Logo do programa é obrigatória na classe e precisa ser uma URL pública
  de imagem (PNG quadrado, no Tia Moça usamos 1350×1350). Negócio sem logo
  precisa de uma imagem padrão gerada (iniciais sobre a cor do negócio)
  antes de ligar a Wallet dele — o cartão web não tem essa exigência.

## O que já existe hoje (inspeção de 26/12/2026)

### Sistema novo (`multi-tenant-management`)

- `lib/app.js`: rota `fidelidade/wallet` responde **501** ("Google Wallet
  ainda não está disponível neste negócio. Use o cartão web."). O painel
  recebe `wallet: { configurado: false, clientes: 0, pendentes: 0 }` fixo e
  a ação `reprocessar-wallet` é um faz-de-conta (`reprocessados: 0`).
- **Configuração por negócio já existe**: a tabela `negocios` tem a coluna
  `wallet` (JSON), preenchida no cadastro e no seed com
  `{ issuerName, programName, logoAlt, prefixoCodigo: "SR:" }`, e exposta em
  `identidade()`. É o lugar certo para guardar também `classSuffix`,
  `walletAtivo` e a URL pública da logo — sem tabela nova.
- Front pronto esperando: `site/fidelidade/fidelidade.js` já tem o botão
  "Salvar no Google Wallet" (só Android, só com `c.googleWallet && c.ativo`)
  chamando `POST /api/fidelidade/wallet?c=…&k=…` e seguindo `j.saveUrl`;
  `site/painel/fidelidade.js` já desenha o bloco Wallet (configurado,
  clientes com cartão, pendências, botão "Tentar sincronizar de novo").
  ⚠️ Divergência encontrada: o front espera campos (`saldo`,
  `premiosDisponiveis`, `googleWallet`, `numeros`, `regra`, `erros`) que
  `cartaoSaida()`/rota do painel ainda não devolvem nesses nomes — conferir
  e alinhar na implementação da Fase 5 (não mexido nesta rodada).
- Banco: **não há** tabelas `wallet_sync`/`fidelidade_erros` no sistema novo
  (existiam no antigo). A fila de sincronização precisa ser recriada,
  etiquetada com `negocio_id`, como todo o resto.

### Sistema antigo (Tia Moça) — como era feito e provado

Código em `~/workspace/tia-moca-etapa2/repo/lib/google-wallet.js` (248 linhas,
sem biblioteca, testado de verdade no POCO em modo demo em 20/12/2026):

- Segredos no Cloudflare: `GOOGLE_WALLET_ISSUER_ID`,
  `GOOGLE_WALLET_CLASS_SUFFIX`, `GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL`,
  `GOOGLE_WALLET_PRIVATE_KEY` (+ `GOOGLE_WALLET_LOGO_URL` opcional).
- JWT RS256 assinado com WebCrypto (chave PKCS8 da conta de serviço);
  token OAuth2 com escopo `wallet_object.issuer`, com cache.
- `garantirClasse()`: GET na classe; 404 → POST cria; divergiu → PATCH
  corrige. `reviewStatus: "UNDER_REVIEW"` (classe em draft não aceita
  objetos). Classe com `issuerName`/`programName` = nome do restaurante,
  logo, hero, `hexBackgroundColor`, regra em `textModulesData`, links.
- `sincronizarObjeto()`: objeto determinístico `ISSUER.tm_<codigo>` (nunca o
  telefone), `loyaltyPoints.balance.int` = saldo, QR `TMF:<codigo>`,
  `state` ACTIVE/INACTIVE; cria com POST ou atualiza com **PATCH** (nunca
  PUT parcial).
- `linkSalvar()`: garante classe+objeto e assina JWT `typ: savetowallet`,
  `aud: google`, `origins: [origem]`, payload só referenciando o objeto já
  criado → `https://pay.google.com/gp/v/save/<jwt>`.
- Fila `wallet_sync` no D1 com reprocessamento pelo painel: se o Google
  falhar na hora do selo, o pedido **não** quebra; a sincronização fica
  pendente e é refeita depois.

Esse código é a base: a Fase 5 é generalizar (tirar nome/cor/logo/URL fixos
do Tia Moça e ler do cadastro do negócio), não reescrever.

## Desenho proposto (Fase 5)

### Identidades e IDs

- **Um emissor só, seu** (o produto), criado uma vez. Não reutilizar o
  emissor atual do Tia Moça como emissor do produto: ele nasceu como "do
  restaurante" (perfil comercial dele). O Tia Moça continua como está até a
  migração; ao migrar, ele vira uma classe dentro do emissor do produto
  (cartões demo antigos dele são só de teste — o seu — então não há cliente
  real para migrar na Wallet; o saldo real vive no D1).
- Classe por negócio: `classId = <ISSUER_ID>.neg<negocio_id>_<slug>`
  (ex.: `3388….neg3_sabor-de-familia`). Sufixo guardado em
  `negocios.wallet.classSuffix` no onboarding; nunca muda depois (slug pode
  mudar no cadastro um dia, o ID da classe não).
- Objeto por cliente: `objectId = <ISSUER_ID>.neg<negocio_id>_<codigo>`
  (código do cartão em minúsculas). Determinístico, sem telefone, sem
  colisão entre negócios — o mesmo telefone em dois restaurantes são dois
  objetos diferentes, como já é no D1.
- QR do objeto: manter o prefixo por negócio já previsto
  (`wallet.prefixoCodigo`, hoje `"SR:"` para todos — passar a incluir o slug
  ou o id, ex.: `SR3:<codigo>`, para o balcão saber de qual negócio é).

### Classe criada no onboarding (via API, sem console)

Quando você cadastrar um negócio novo no `/admin/` (ou ligar a Wallet de um
existente), o sistema chama `garantirClasse(negocio)`:

- `issuerName` e `programName`: nome do negócio (o cliente final vê a marca
  do restaurante, não a do produto — é o que a classe permite e o que o
  dono quer). Recomendado ≤ 20 caracteres para não cortar na tela; nome
  longo usa `nome_curto`.
- `programLogo`: URL pública da logo do negócio (upload pelo painel, servida
  pelo próprio Pages). Sem logo → não liga a Wallet até ter imagem (ou gera
  imagem padrão com iniciais).
- `hexBackgroundColor`: cor principal do cadastro (`cores`).
- `heroImage`: foto do negócio, se houver.
- `textModulesData`: regra do programa (selos/prêmio/mínimo) — atualizada
  via PATCH quando o dono mudar a regra no painel.
- `linksModuleData`: cardápio e cartão web **daquele slug**.
- `reviewStatus: "UNDER_REVIEW"`.

Mudança de nome/logo/cor/regra no painel → PATCH na classe (o Google propaga
para todos os cartões daquela classe). Negócio pausado → para de emitir
link novo e marca objetos como `INACTIVE` conforme forem sincronizando
(não apagar nada).

### Objeto e sincronização

- Botão no cartão web (já existe no front) → `POST /api/<slug>/fidelidade/wallet`
  valida código+chave, garante classe e objeto com o saldo atual e devolve
  `saveUrl` (JWT `savetowallet` com `origins` = origem do site).
- Toda mudança de saldo (selo de pedido, estorno, ajuste manual, prêmio
  completado/resgatado, sair/voltar do programa) agenda sincronização:
  PATCH do objeto com saldo/textos/estado. Falhou → grava em `wallet_sync`
  (nova tabela com `negocio_id`, `cliente_id`, motivo, tentativas,
  último erro) e o painel mostra pendência com botão de reprocessar —
  exatamente o comportamento que o front do painel já espera.
- `cartaoSaida()` passa a devolver `googleWallet: true/false` (segredos
  presentes **e** negócio com Wallet ligada **e** logo ok) para o botão
  aparecer só quando funciona. Sem segredo configurado, tudo segue como
  hoje: cartão web para todos, botão escondido, 501 vira resposta amigável.

### Segredos (Cloudflare Pages, uma vez só — não por negócio)

```
GOOGLE_WALLET_ISSUER_ID
GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL
GOOGLE_WALLET_PRIVATE_KEY      (a chave privada do JSON, com \n escapado)
```

Some o `GOOGLE_WALLET_CLASS_SUFFIX` do sistema antigo (a classe agora é por
negócio, derivada do cadastro). Nenhum segredo por restaurante, nenhum
segredo no Git/chat. Rotação: criar chave nova na conta de serviço, trocar o
segredo, apagar a antiga.

### O que dá para implementar já, sem aprovação externa

Tudo o que é código, em modo demo, testando só com a sua conta:

1. `lib/google-wallet.js` generalizado a partir do código do Tia Moça
   (classe/objeto/link por negócio), com testes locais usando servidor
   simulado, como foi feito na etapa 2.
2. Tabela `wallet_sync` etiquetada + ganchos de sincronização nos pontos de
   saldo + reprocessamento real no painel.
3. Rota `fidelidade/wallet` de verdade (com 501 amigável enquanto não
   houver segredo) e `googleWallet` no `cartaoSaida()`; alinhar os nomes de
   campo que o front já espera.
4. Criação/atualização da classe no onboarding e ao editar identidade/regra.
5. Teste ponta a ponta em modo demo com o seu POCO (conta Admin salva
   cartão "[TEST ONLY]") para 2 negócios demo lado a lado — prova do
   isolamento também na Wallet (classe A não vaza para B).

O que **não** dá sem o Google: cliente final de verdade salvar o cartão.
Isso só depois do acesso de publicação aprovado (passo a passo abaixo).
Enquanto isso, vender o produto com cartão web e Wallet como "em ativação"
é honesto; não prometer Wallet para cliente novo antes da aprovação.

## Passo a passo do Isaque (Google Cloud + Google Pay & Wallet Console)

> Você já fez esse caminho uma vez para o Tia Moça (20/12). Agora é repetir
> **uma vez** para o emissor do produto. Nenhuma senha é pedida aqui nem
> deve ser colada em chat/Git: a chave JSON vai direto para o segredo do
> Cloudflare. Rótulos abaixo são os das telas (em inglês no console).

### A. Criar o emissor do produto

1. Entre no **Google Pay & Wallet Console** com a sua conta Google (a mesma
   do produto, não a de um restaurante).
2. No cartão **Google Wallet API**, clique em **Create a pass** →
   **Build your first pass** e aceite os termos da Google Wallet API.
   Isso cria o emissor em **Demo Mode**.
3. Abra **Google Wallet API** no menu esquerdo e anote o **Issuer ID**
   (número longo ao lado do título). Ele vai virar o segredo
   `GOOGLE_WALLET_ISSUER_ID`.
4. Em **Business Profile** (menu esquerdo), complete o perfil comercial do
   produto (seus dados / dados do negócio do produto) e selecione ou crie o
   **payments profile**. Sem perfil completo, não há publicação.
   - Dica: use o nome do produto quando ele tiver nome; o perfil é seu, não
     de um restaurante cliente.

### B. Projeto no Google Cloud + conta de serviço

5. No **Google Cloud Console**, crie um projeto novo para o produto
   (ex.: `multi-tenant-wallet`) — separado do `tia-moca-fidelidade`.
6. Em **APIs & Services → Library**, procure **Google Wallet API** e clique
   em **Enable**.
7. Em **IAM & Admin → Service Accounts → Create service account**, crie a
   conta (ex.: `wallet-produto`). **Não precisa dar papel (role) no projeto.**
8. Abra a conta criada → aba **Keys → Add key → Create new key → JSON →
   Create**. Baixa um arquivo `.json` no seu PC: trate como senha. Anote o
   e-mail da conta (`...@....iam.gserviceaccount.com`).

### C. Ligar os dois consoles

9. De volta ao **Google Pay & Wallet Console**: menu **Users → Invite a
   user**, cole o e-mail da conta de serviço, em **Access level** escolha
   **Developer** e clique em **Invite**. (Sem isso, a API responde erro de
   permissão mesmo com a chave certa.)

### D. Segredos no Cloudflare (quando o Pages do produto existir)

10. No seu PC (PowerShell: use `npx.cmd`), na pasta do projeto:
    ```
    npx.cmd wrangler pages secret put GOOGLE_WALLET_ISSUER_ID --project-name multi-tenant-management
    npx.cmd wrangler pages secret put GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL --project-name multi-tenant-management
    npx.cmd wrangler pages secret put GOOGLE_WALLET_PRIVATE_KEY --project-name multi-tenant-management
    ```
    A chave privada é o campo `private_key` de dentro do JSON baixado
    (começa com `-----BEGIN PRIVATE KEY-----`). Cole só no terminal do
    wrangler. Depois de confirmar que funciona, apague o JSON do PC ou
    guarde em local seguro fora do Git.

### E. Testar em modo demo e pedir publicação

11. Com o código da Fase 5 no ar e os segredos postos, abra o cartão web de
    um negócio demo no seu POCO (sua conta é Admin do emissor) e toque em
    **Salvar no Google Wallet**. O cartão entra com "[TEST ONLY]" — é o
    esperado no demo. Confira logo, cor, nome do negócio e saldo; faça um
    pedido de teste e veja o saldo mudar na Wallet.
12. Tire **capturas de tela** do cartão salvo (frente e detalhes) — o Google
    pede como parte dos pré-requisitos.
13. Pré-requisitos da publicação: **Business Profile** completo, **pelo
    menos uma classe criada** (a do passo 11 já conta) e as capturas.
14. No **Google Pay & Wallet Console → Google Wallet API**, na caixa
    **Get publishing access**, clique em **Request publishing access** e
    siga o formulário (descreva o modelo: plataforma que emite cartão
    fidelidade para pequenos negócios locais clientes, com autorização
    deles — é o modelo de agregador dos termos).
15. Aguarde a revisão do time do Google Wallet (eles avisam por e-mail).
    Aprovado: o "[TEST ONLY]" some e qualquer cliente com Google Wallet
    salva o cartão — de qualquer negócio da plataforma, sem novo processo.

### Se o Google recusar ou pedir ajustes

- O cartão web continua funcionando para todos; nada quebra.
- Leia o motivo, ajuste (perfil, capturas, descrição do modelo) e peça de
  novo. Não crie emissores paralelos para "tentar de novo" sem entender a
  recusa — um emissor só é o desenho.

## Riscos e cuidados

- **Marca de terceiro**: só emitir classe de negócio que autorizou nome/logo.
  Guardar esse "ok" (data e quem deu) no cadastro do negócio.
- **Negócio que sai da plataforma**: desligar emissão nova, objetos
  `INACTIVE`, e o saldo continua consultável no cartão web enquanto o
  cadastro existir. Combinar isso no termo com o dono para não virar briga.
- **Chave da conta de serviço vazada** = qualquer um emite/atualiza cartão
  do seu emissor. Segredo só no Cloudflare, rotação fácil (passo D).
- **Saldo é do D1**: a Wallet é vitrine. Se divergir, o D1 manda e a
  sincronização corrige no próximo PATCH/reprocessamento.
- **iPhone**: Google Wallet não resolve; cartão web segue sendo o caminho
  (Apple Wallet é outro processo, fora desta fase).

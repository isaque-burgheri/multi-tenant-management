# Compilado de decisões — modelos base por categoria

Montado com o Isaque em 2026-12-26. Estado: sistema multi-tenant publicado; Tia Moça e Sabor de Família são amigos/fundadores de estudo, não clientes pagantes.

## Decisões fechadas
1. Um sistema, um banco, personalização por cadastro. Negócio novo nasce de modelo por categoria, nunca com cara de outro negócio.
2. Categorias: Restaurante, Padaria, Barbearia, Salão de beleza, Manicure, Genérico.
3. Restaurante/Padaria: fluxo de pedido/encomenda. Barbearia/Salão/Manicure: vitrine de serviços + agendar pelo WhatsApp (agenda interna só se cliente real pedir).
4. Login do dono: usuário simples ou e-mail; e-mail opcional no cadastro, obrigatório quando virar pagante (recuperação de senha, avisos em massa, cobrança).
5. Admin: cadastrar, pausar (público fora do ar, dono entra), reativar, resetar dono, excluir com confirmação digitada, trocar própria senha.
6. Animação encanta e chama atenção: hero animado por categoria com código próprio e leve, entrada no scroll, hover; respeitar prefers-reduced-motion; nunca depender só de cor (daltonismo).
7. Sem gastar: nada de assinatura agora. Higgsfield free não gera (sem créditos, marca d'água); trial 3 dias pede cartão e renova caro — se um dia, mutirão planejado, gerar tudo, baixar e cancelar no mesmo dia. Estrutura pronta para vídeo de fundo opcional por negócio.
8. Referências são inspiração para adaptar, nunca copiar código/assets sem licença. Skills externas: auditar fonte, só texto puro seguro (regra dele de 25/12).
9. Nome do produto, preço, domínio e próximos alvos: decisões dele, ainda abertas. Preço sugerido no plano (não decidido): implantação R$300–500 + R$99–149/mês.

## Referências guardadas
- Arsenal Cardoso Creative: 60fps, Component Gallery, Unicorn Studio, Effect Atlas, skills.sh, getdesign.md, 21st.dev, MotionSites.
- Pizzaria cinematográfica Higgsfield (@srii_tech_ DgvFJQcP2CI): pizza girando, ingredientes flutuando.
- Manicure slot machine (@wesleyautomates DhTdZCPpAJG): ajustar antes de usar.
- Barbearia: fila ao vivo na TV (@barberq.uk DhGhT-qtzI3); ver corte antes com totem/IA (@victoralpine Dgn4KJBHKHP); menu de videogame (@ae.visual.kevin DaLOqDGBu4N). Detalhe em referencias-barbearia.md.

## A estudar juntos (não implementar sem ele)
- Barbearia: fila com senha + tela pública + aviso WhatsApp; prévia de corte com foto/IA (custo, LGPD); estética game na seleção de barbeiro/serviço.
- Manicure: slot machine adaptada (cor da semana? desconto pequeno? só brincadeira?).
- Restaurante/Padaria: vídeo de fundo gerado vs animação em código; fotos reais dos donos.
- Salão: o que diferencia do modelo manicure além de cor/texto.
- Todos: página comercial do produto, nome, preço, domínio, Google Wallet (emissor único), virada de endereço dos fundadores.

## Pendências práticas
- Pix real do Tia Moça (hoje é exemplo); preços do Sabor de Família confirmar com dono; fidelidade Tia Moça inativa até dona validar.
- GitHub Actions/imagens: colar workflow e arrastar 2 imagens (manual dele ou navegador guiado).
- Conversa com os dois amigos: apresentar funcionando, sem pressão; receita depende dessa conversa.

## Acrescentado por ele em 2026-12-26 (noite)
- Barbearia: conectar no Google Agenda do dono seria legal — adicionar os cortes na agenda dele; o próprio cliente poderia ver também (disponibilidade). Viável via OAuth do Google por dono; cliente vê só horários livres/ocupados, nunca detalhes dos eventos alheios.
- Manicure: cor da semana — deixa a manicure decidir; é serviço independente. Slot machine, se entrar, é decisão dela/ajuste com ela.
- Salão: sem referência ainda ("não vai ter animações de mão mudando as unhas, uai"); manter modelo elegante simples até aparecer referência.
- Último item (nome/preço/domínio/página comercial/Wallet/virada): ele ainda não sabe opinar.
- Nome + domínio: pretende parar em algum momento para criar um nome junto e registrar um domínio. Perguntou se daria domínio para cada cliente: sim, domínio próprio por cliente é possível (custo anual por domínio) ou subdomínio do produto (grátis); decidir por plano.
- Preço/prospecção: pretende colocar Muse para caçar contatos no Google Maps oferecendo o serviço; evoluir em como fazer (abordagem, preço, limites anti-spam/LGPD) antes de sair contatando.

## Vídeos hero por categoria (2026-12-26, noite)
- Isaque aprovou todos os vídeos gerados ("Já faz tudo, todos os sites base"):
  restaurante, padaria, barbearia, salão, manicure e pizza — a pizza virou
  categoria própria **Pizzaria** no cadastro.
- Vídeos comprimidos 720p sem áudio (0,45–0,76 MB) + poster WebP em
  `site/media/hero-<categoria>.mp4/.webp`, hospedados no próprio Pages.
- Negócio novo nasce com o vídeo da categoria; poster imediato, vídeo só sem
  reduced-motion/economia de dados/conexão muito lenta, pausa fora da tela.
- Genérico sem vídeo. Fundadores e negócio de teste intocados.

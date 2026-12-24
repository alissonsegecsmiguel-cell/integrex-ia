# Design system — INTEGREX.IA

A composição minimalista do protótipo local foi aprovada em 24/12/2026. O catálogo reconstruído ainda será avaliado. Abra `catalogo/design-system__integrex-ia.html` com dois cliques: começa na demonstração, sem servidor ou rede. Configurações → Ver catálogo de componentes abre a visão geral com índice numerado e sete grupos; o último reúne os cinco modos.

## Referências reutilizáveis

- `publico/design-system/tokens.css`: somente tokens `--ix-`, temas claro e escuro, fonte do sistema, seis tons de IA sem relação com marcas e contraste AA.
- `publico/design-system/componentes.css`: composição, controles, dicas, anéis, mensagens, diálogos e catálogo.
- `publico/design-system/icones.svg`: 25 símbolos em SVG, traço único, incluindo seis formas próprias para IAs. O catálogo incorpora cópias exatas dos estilos e das definições; um teste impede divergência. Sem biblioteca, fonte externa ou etapa de build.

## Composição e componentes

| Componente | Regra |
|---|---|
| Trilho | 56 px no computador; 48 px até 560 px, como no protótipo aprovado. Recolhido por padrão. Conversas abrem por cima, com nomes, Esc, foco contido e retorno ao botão de origem. |
| Conversa | Sem moldura nem cabeçalho. Coluna de até 720 px, topo de 48 px; no celular, topo de 24 px e laterais de 14 px. Pedido à direita, resposta livre com símbolo de autoria. |
| Campo único | Até 720 px, 20 px acima da borda inferior, convite “Escreva seu pedido”. Modos, opções e envio na mesma barra, com quebra natural no celular. O nome completo da revisão nunca é truncado. | Com foco no texto, uma borda só: a de fora fica mais forte (`--ix-foco`, 2 px visuais) e o texto não ganha caixa própria; os ícones mantêm o foco próprio.
| Modos e custo | Cinco ícones; só o modo ativo mostra o nome. Uma única contagem em pontos, junto ao envio, com nome acessível de uma, duas ou três chamadas. Setas, Home e End também funcionam. |
| Ícone e dica | Alvo mínimo de 36 × 36 px, nome acessível e dica curta em português no mouse e no foco. Posição limitada à janela, inclusive em diálogos. Esc dispensa a dica; foco visível de 3 px. | Ícones novos: lápis (`ix-lapis`, renomear) e ordem (`ix-ordem`, participantes e quem começa).
| Aviso de uso no campo | `.ix-aviso-uso`: linha curta abaixo de 20%, na cor do nível (`--ix-aviso` ou `--ix-erro`), com botão sublinhado "Usar …" de 36 px que troca o modo. Nunca um anel fora da lateral e do painel. |
| Agente Dev | `.ix-dev-etapas` (uma linha por etapa, a atual em destaque), `.ix-dev-info` (informações do relato em texto pequeno, com níveis `atencao` e `erro`) e `.ix-dev-acoes` (Abrir, Abrir pasta, Desfazer). Ícone `ix-pasta` para o projeto. |
| Arquivos e pastas | `.ix-plano`: antes e depois lado a lado, empilhado no estreito, com rolagem própria; `.ix-campo-linha`: caixa de marcação com rótulo, alvo de 36 px. |
| Painel de visualização | `.ix-painel` com `.ix-painel-barra` (abas `.ix-painel-aba` e ícones), `.ix-painel-conteudo` (iframe, tabela `.ix-painel-tabela` com cabeçalho fixo e `.ix-num`, imagem com zoom) e `.ix-painel-divisoria`. Ícones `ix-externo`, `ix-expandir`, `ix-computador` e `ix-celular`. No estreito, cobre a conversa. |
| E-mail | Diálogo largo com as quatro categorias; `.ix-email-item` por mensagem, informações em `.ix-dev-info` (Desconfie no nível `erro`) e ações em `.ix-dev-acoes`. Ícone `ix-email` no trilho. |
| Uso por IA | Anel de 30 px com símbolo próprio, mesma leitura para todas as IAs: janela mais apertada, cheio = livre. Dica em linhas (nome, "5 horas: N% livre, volta …", "Semana: …"), com só a linha apertada colorida pelos tokens `--ix-aviso-inverso` e `--ix-erro-inverso`. Níveis: cor da IA (20%+), `--ix-aviso` (10–19%), `--ix-erro` com "perto do fim" (<10%) e símbolo riscado em 0%; sem dado, anel tracejado. Clique abre o painel único (`.ix-uso-painel`, tabela `.ix-uso-tabela`). |
| Opções | Agente, esforço e histórico ficam em ícones. Fora do padrão, marca em losango e estado acessível. Nomes de agentes continuam em texto na escolha. |
| Resposta e ações | Símbolo tem dica com nome e motivo. Copiar, salvar, refazer, preferência e etapas aparecem no mouse, no foco e sempre no toque. Código largo rola dentro do bloco. |
| Texto necessário | Erros, avisos, espera, nomes de conversas e agentes, configurações, detalhes e confirmação de apagar permanecem em texto. No catálogo, exclusão afeta apenas exemplos em memória. |

As três caixas de Modo/Agente/Esforço, barras de uso, cabeçalho de conversa e ações de texto substituídas por ícones foram removidas. Sem logo elaborado ou imitação de marca. A cor não substitui forma, nome acessível ou estado.

## Acessibilidade e validação

Texto com contraste mínimo de 4,5:1; foco e controles com 3:1 nos dois temas. Controles nativos, rótulos acessíveis, foco visível, Tab e Shift+Tab, Esc e retorno de foco em diálogos. Respeitar movimento reduzido; sem animação contínua ou consulta em segundo plano.

`npm test` confere cores, símbolos, leveza e consistência. `npm run verificar:catalogo` usa Edge ou Chrome instalado em perfil temporário, sem login e com rede bloqueada: 40 cenários (dois temas, quatro larguras e cinco modos), texto/código longos, dicas nas bordas, teclado, toque e ações. Guarda prints e resultados somente em `relatorios/fila/`. Havendo o protótipo local, gera também 20 comparações lado a lado. O HTML fica abaixo de 100 KB.

A demonstração não chama IAs nem acessa dados reais. Pedidos e respostas entram por `textContent` e nós do DOM, nunca por HTML interpretado.

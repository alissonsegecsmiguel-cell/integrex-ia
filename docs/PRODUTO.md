# INTEGREX.IA: o que o sistema faz

Chat local, só para o Alisson, no Windows. Ele escreve um pedido e o sistema escolhe entre o Claude (pelo Claude Code) e o ChatGPT (pelo Codex).

**Prioridades, nesta ordem:** ser leve, gastar poucos tokens e aceitar outras IAs e agentes de fora com facilidade.

## Modos

| Modo | O que acontece | Chamadas |
|---|---|---|
| **Automático** (padrão) | As regras escolhem um dos dois | 1 |
| **Claude** | Vai direto para o Claude | 1 |
| **ChatGPT** | Vai direto para o Codex | 1 |
| **Os dois** | Respostas lado a lado, com o botão "Preferi esta" | 2 |
| **Um faz, o outro revisa** | A primeira IA responde, a segunda critica e a primeira entrega a versão final | 3 |

A tela mostra o número de chamadas antes do envio e, depois, quem respondeu e por quê.

Na composição minimalista aprovada em 24/12/2026, os cinco modos ficam em ícones e só o ativo mostra o nome. O número de chamadas aparece uma única vez, em pontos junto ao envio, com nome acessível. Quem respondeu aparece por símbolo próprio do projeto; a dica informa a IA e o motivo. Sem logos ou cores das marcas.

## Regras da escolha automática

- **Troca pelo nome (tarefa 11g), sem gastar e só no Automático:** "Quero que o ChatGPT responda agora", "passa pro Claude" refazem a **última pergunta** com a outra IA, e essa frase fica visível na conversa mas não vai para nenhuma IA. "ChatGPT, escreva uma headline" manda essa mensagem para ele. "Daqui pra frente usa o Claude" fixa a IA até você pedir outra ou começar outra conversa. "O que os dois acham?" usa o modo Os dois. "Compare o ChatGPT com o Claude" e "o que é o Codex?" são perguntas normais. O pedido pelo nome vence as regras de assunto e a dica mostra "você pediu o ChatGPT". IA sem limite: o sistema avisa e sugere a outra, sem trocar sozinho. Sem pergunta anterior: "Certo, a próxima vai para o ChatGPT". Esses avisos aparecem como INTEGREX.IA, sem botão de refazer. Aceita "chat gpt" separado, sem acento e com erro de uma letra.
- **Data certa:** toda chamada leva a data e a hora do computador logo antes do pedido, e a instrução base explica que a IA está dentro do INTEGREX.IA.
- O histórico vai para qualquer IA na troca: a pergunta e a resposta do Claude chegam ao ChatGPT, e o contrário. Com "Sem histórico" ligado, o ícone fica marcado.

- Ficam em `dados/regras.json`. O arquivo é criado na primeira abertura a partir de `exemplos/regras.json`.
- A comparação ignora acentos e maiúsculas e só vale para palavra ou expressão inteira.
- Cada regra tem nome, IA, palavras e peso. Vence a maior soma. Uma vencedora clara pode trocar a IA; a nova IA recebe o contexto recente, com os mesmos limites da conversa.
- Empate ou nenhuma regra: mantém a IA que entregou a última resposta final da conversa. O motivo mostrado é "continuando a conversa". Erro, resposta parcial, resposta descartada e etapa de revisão não mudam essa referência.
- Em conversa nova, sem uma IA anterior, o padrão é Claude. A escolha é local, sem chamar uma IA para decidir.

Exemplos que precisam passar no teste:

| Pedido | Vai para |
|---|---|
| Escreva a copy da página de vendas | Claude |
| Revise este e-mail de lançamento | Claude |
| Crie um roteiro para o YouTube | Claude |
| Analise este depoimento | Claude |
| Corrija o CSS desta página | ChatGPT |
| Deu erro no npm install | ChatGPT |
| Crie uma função em JavaScript | ChatGPT |
| Por que o commit falhou? | ChatGPT |
| Qual é a capital da Austrália? | Claude (conversa nova, sem regra) |

Sequência obrigatória na mesma conversa: pedido de código vai para ChatGPT; "agora muda isso" continua no ChatGPT, com motivo "continuando a conversa"; "escreva a copy da página" troca para Claude levando o contexto recente. Em outra conversa nova, "quero fazer isso" vai para Claude. Escolher uma IA manualmente continua respeitando essa escolha.

## Conversa

- Conversa sem moldura ou cabeçalho, coluna de até 720 px e campo único embaixo. Em repouso, fora da conversa só aparecem o nome do modo ativo e o convite do campo. Trilho recolhido de 56 px no computador e 48 px no celular, conforme a referência aprovada.
- Agente, esforço e histórico ficam em ícones no campo; um sinal mostra quando saem do padrão. Ícones têm nome acessível, dica pelo mouse e pelo teclado, foco visível e área mínima de 36 px. No celular, o campo aparece sem rolar; conversas abrem por cima, com nomes em texto, e fecham com Esc.
- Ações de copiar, salvar e refazer são discretas, visíveis no mouse, no foco e sempre em tela de toque. Erros, avisos, configurações e confirmações continuam em texto.
- Envia só as últimas 6 mensagens (editável), mesmo quando a IA muda no meio.
- Botões: Nova conversa, Copiar, Salvar, Cancelar e Refazer com a outra IA. Refazer mantém a resposta anterior na tela e não a envia como contexto.
- **Salvar resposta:** grava só o texto daquela resposta em `dados/salvos/`, sem chamar nenhuma IA. O Alisson confirma o nome (até 80 letras, números, espaços, hífen ou sublinhado) e escolhe `.md` (padrão) ou `.txt`. Nunca sobrescreve: nome repetido ganha `-2`, `-3`. O nome não pode sair da pasta. Depois de salvar, a tela mostra o caminho e o botão **Abrir pasta**, que abre só `dados/salvos/`. Nada é salvo sem o clique.
- Conversas podem ser criadas, abertas, renomeadas e apagadas (com confirmação). Renomear troca o nome do arquivo sem sobrescrever outro.
- Conversa longa mostra uma sugestão para começar outra.
- Limite de 5 minutos por chamada, com o tempo de espera visível.
- Mostra os tokens usados quando o programa informar. Sem informação, mostra "não informado", nunca zero.
- Cada conversa fica em um JSON em `dados/conversas/`, criado só no envio da primeira mensagem e atualizado a cada resposta final. O nome usa a data e o início do pedido, sem acentos nem caracteres especiais; um nome repetido nunca sobrescreve outro arquivo.
- A lista lateral usa somente nomes e datas dos arquivos. O conteúdo é carregado apenas ao selecionar uma conversa. Excluir exige confirmação na tela e apaga somente o arquivo daquela conversa.

## Uso restante dos planos

Leitura padronizada (tarefa 04a): o mesmo componente para qualquer IA, alimentado pelos mesmos campos. Cobrindo o nome, nada muda na forma de ler.

- Sempre "livre", nunca "usado", arredondado para baixo. Janelas com os mesmos nomes e ordem: "5 horas" e "Semana". O nome sai da duração da janela ("24 horas", "30 dias" para outras).
- Um anel por IA no trilho, com o símbolo próprio no centro, mostrando a janela com menos livre. Cheio significa livre.
- Dica sempre no formato: nome da IA, depois "5 horas: 62% livre, volta às 14:30" e "Semana: 59% livre, volta domingo às 23:20". Hoje mostra só a hora; nos próximos 6 dias, o dia da semana; depois, a data. Horário do computador.
- O clique abre um painel único com todas as IAs, colunas alinhadas (IA, 5 horas, Semana, Leitura) e um botão que atualiza todas.
- Níveis iguais para todas, pela janela mais apertada: 20% ou mais na cor da IA; 10% a 19% âmbar; menos de 10% vermelho, com "perto do fim"; 0% vermelho com o símbolo riscado e "esgotado". Anel e símbolo mudam de cor; na dica e no painel, só a linha da janela apertada. Sem animação.
- Abaixo de 20%, perto do campo aparece uma linha curta (por exemplo "ChatGPT esgotado, volta às 14:37 · Usar Claude"), na cor do nível, só para IAs que o modo atual pode usar; o final é um botão que troca o modo. Anéis só na lateral e no painel. No Automático, se as regras escolherem uma IA esgotada, o sistema pergunta antes de enviar e oferece a outra; nunca troca sozinho.
- Sem dado: anel tracejado e "não informado" na janela que faltar, nunca 0% nem 100%. Leitura vencida: "atualize para ver".
- Atualiza ao abrir, depois de cada resposta e no botão Atualizar uso. Nada roda em segundo plano; no máximo uma leitura por minuto, com prazo de 10 segundos.
- O limite é o do plano inteiro, então inclui o que foi gasto fora do INTEGREX.IA.

## Economia de tokens

- Chamada enxuta: a IA recebe só uma instrução curta, o contexto escolhido e o pedido, sem as instruções e ferramentas de programação dos dois programas.
- Contexto: últimas 6 mensagens, com teto de 12.000 caracteres. O que passar é cortado por mensagens inteiras, da mais antiga para a mais nova, e a tela avisa. O pedido atual nunca é cortado.
- Botão **Sem histórico**, para pergunta solta.
- Esforço (tarefa 11h): **Automático** (padrão), **Econômico** ou **Caprichado**, no mesmo ícone; a escolha manual vence. No Automático, regras locais sem gastar IA decidem antes de responder (`dados/niveis.json`, exemplo em `exemplos/niveis.json`, editável como as regras de IA): pedido explícito ("capricha", "pensa bem" / "rapidinho"), depois sinais de pedido simples (correção, tradução, resumo, WhatsApp, copy curta, planilha simples, ajuste pequeno, conversa) e depois de pedido forte (página de venda, roteiro, proposta, estratégia ou análise, comparação com critérios, código). Na dúvida, Econômico. Em texto longo colado, só o começo e o fim contam, porque tamanho sozinho não decide. Perto do fim do limite (mesmo ponto do vermelho), o Automático fica no Econômico, ou passa o Caprichado para a outra IA quando a escolha da IA foi automática; a dica diz o motivo.
- Modelo de verdade por nível: Claude `sonnet` / `opus`, ChatGPT `gpt-6-luna` / `gpt-6.2-sol`. Se o `opus` for recusado ou falhar antes de começar a responder, o mesmo pedido vai no `sonnet` com esforço alto e a dica avisa. Modelo digitado à mão é mantido. Nas Configurações, cada nível tem uma lista com nomes simples ("Rápido", "Mais forte") e "Outro" para digitar.
- Dica da resposta: IA, nível e motivo ("ChatGPT, caprichado: roteiro completo"). Resposta no Econômico tem o ícone **Refazer no caprichado** (uma chamada a mais, uma vez só, nunca sozinho).
- Aprende com as correções, sem gastar e sem guardar o texto do pedido: `dados/correcoes.json` guarda só o tipo de pedido, a escolha e a correção (trocou de IA, mudou o nível, refez). Depois de 3 correções iguais, oferece uma vez ("Usar o ChatGPT para roteiro completo?"); só muda com o clique, e Configurações → Preferências aprendidas tem Desfazer.
- Migração automática, uma vez: quem estava no padrão Econômico passa para Automático, e o modelo padrão antigo do Claude vira `sonnet`/`opus`.
- Dev: o Automático decide o nível pelas mesmas regras (ajuste claro no Econômico); o ritmo da tarefa 11 não muda.
- No ChatGPT, exige Codex 0.180.0 ou mais recente: Econômico usa `gpt-6-luna` com esforço `low`; Caprichado usa `gpt-6.2-sol` com esforço `high`. No Claude, Econômico usa `sonnet` com esforço `low` e Caprichado usa `opus` com esforço `high`. O modelo é sempre explícito, sem prioridade rápida. Cada um pode ser trocado nas configurações.
- Resposta direta por padrão, porque o texto que a IA escreve também gasta limite.
- **Tom de voz (tarefa 11f):** `dados/tom.md` (pessoal, fora do Git; até 1.500 caracteres) vai logo depois da instrução base, num bloco que só muda quando o Alisson edita, para o cache reaproveitar. Entra nas respostas do chat (inclusive comparação e rascunho da revisão), na versão final da revisão e no relato do Dev. Não entra na crítica, no plano, na execução e conferência do Dev, nos planos de pastas, na triagem de e-mail, nos pedidos de agentes de fora nem em respostas de formato fixo (bloco de arquivos para criar). Ordem de força: pedido atual, agente escolhido, tom; um agente com `Tom: próprio` no cabeçalho dispensa o tom pessoal. Sem arquivo, vazio ou acima do limite (editado à mão), nada é enviado e tudo funciona como antes. Na primeira abertura, `exemplos/tom.md` (genérico) é copiado se não existir. Editar em Configurações → Tom de voz, com contador, limite e "Voltar ao anterior" (o texto anterior fica em `dados/tom.anterior.md`); vale na mensagem seguinte. Um tom de 1.500 caracteres acrescenta 1.689 caracteres (cerca de 420 tokens) ao envio de cada IA.
- Revisão: a crítica tem no máximo 8 pontos curtos, e a etapa final recebe só o pedido, a primeira resposta e a crítica.
- O modelo de cada IA pode ser trocado nas configurações.
- `configuracoes.modelos` aceita, por IA, `{ "economico": "modelo", "caprichado": "modelo" }`; valores nulos usam os padrões do conector. O formato antigo, um nome de modelo por IA, continua valendo para os dois esforços.
- O catálogo reduzido do Codex fica em `dados/codex-catalogo.json`, só com os modelos usados e sem ferramentas de programação nem as ferramentas experimentais (perguntar ao usuário, relógio, busca de ferramentas), que pesavam cerca de 1.300 a 2.200 caracteres em todo pedido. É refeito quando a versão ou os modelos mudam; não altera o login nem a configuração global. A pesquisa e os subagentes ficam desligados, o acesso continua `read-only` e aprovações são negadas sem espera.
- Modelo não disponível no plano e programa desatualizado mostram o que fazer. A conferência pelo `.bat` mostra a mensagem original de falha, com até 300 caracteres, sem e-mail, chave ou código de autenticação.

## Outras IAs e agentes de fora

- **IAs (tarefa 06):** serviços e modelos locais no formato da API da OpenAI entram por `dados/ias.json` (exemplo em `exemplos/ias.json`) e pela tela Configurações → Outras IAs, com ligar, desligar e testar. Chave só em variável de ambiente do Windows (o arquivo guarda o nome); endereço de fora só com `https`, sem seguir redirecionamento com a chave; IA paga nasce desligada e ligar exige aceitar o custo e um teto de pedidos por dia. Ligada, funciona em todos os modos. Com tudo desligado, nada muda em memória nem no texto enviado. Claude e ChatGPT continuam pelo plano.
- **Agentes de fora (tarefa 07):** outro programa deste computador manda um pedido por `POST /api/v1/perguntar` ou pela ferramenta MCP `perguntar_integrex` (`scripts/mcp-integrex.mjs`, por stdio) e recebe resposta, IA usada, regra e tokens. Desligado por padrão; ao criar um agente, a senha aparece uma vez e fica guardada só como hash. Limite por dia (padrão 20), um pedido por vez, só modos de uma chamada, pausa com uso abaixo de 20% ou ilegível, sem volta infinita e só em `127.0.0.1`. Tela em Configurações → Agentes de fora, com quem pediu, quando, qual IA e quantos tokens, e um botão para desligar tudo. Uso pessoal.

## Abrir e fechar

- Ícone **INTEGREX.IA** na área de trabalho e Win + R com `integrex` ou `ia`, criados pelo `CRIAR-ATALHO.bat` só para o usuário atual, sem administrador. `REMOVER-ATALHO.bat` desfaz só o que ele criou. `ABRIR-INTEGREX.bat` faz o mesmo que o ícone.
- Abre numa janela própria do Edge (`--app`); sem Edge, no navegador padrão. Sem terminal na tela.
- Se já estiver aberto, traz a janela e nunca inicia um segundo servidor.
- Fechou a janela, o servidor encerra 2 minutos depois, nunca durante uma resposta. O sinal é a conexão aberta pela página, não o processo do navegador.
- Se a conexão cair (computador que dormiu, sistema fechado), a página tenta de novo ao voltar à janela; se não der, explica como reabrir.

## Agente Dev

Constrói e altera projetos de verdade, sem abrir o VS Code. É a única exceção à regra de que as IAs só respondem.

- **Quando entra:** escolhido no seletor de agente, ou no Automático quando o pedido junta um verbo de construir (criar, construir, fazer, montar, desenvolver, programar) e algo que se constrói (jogo, site, página, sistema, app, ferramenta, painel, script, extensão). Pedido de texto ou explicação ("crie um roteiro", "como funciona…", "me mostre o código") fica no chat. Na dúvida, fica no chat e aparece "Construir com o Dev".
- **Projeto:** sem projeto citado, cria uma pasta nova na área do agente, com nome curto sem acento (`jogo-cobrinha`, `jogo-cobrinha-2` se existir), a partir dos modelos de `exemplos/projeto-novo/`: **pequeno** (README, AGENTS, HANDOFF, .gitignore e o código) ou **completo** (com design system e fila, para login, banco, clientes ou sistema). Git local com o primeiro commit; GitHub só se o Alisson informar o repositório. Projeto existente só com escolha na tela ou nome sem ambiguidade; nomes parecidos pedem escolha. A pasta do INTEGREX.IA nunca aparece.
- **Ritmos:** Rápido (uma IA diagnostica, faz e confere) e Completo (Claude planeja, ChatGPT executa, Claude confere). Uma decisão só define o ritmo, os pontos de chamadas e o texto da tela: projeto novo pequeno e projeto existente usam o Rápido; projeto novo completo (login, banco, clientes) usa o Completo; a escolha manual vale. No Rápido, testes, prints e página continuam feitos pelo sistema, e só um erro encontrado neles gera uma correção, no máximo uma. Depois do Rápido, o botão "Pedir conferência à outra IA" custa 1 chamada e nunca é automático. Em projeto existente, vai a árvore de arquivos resumida (sem `node_modules`, `dist`, imagens e gerados) e a IA lê só o que precisa. O relato mostra o gasto por IA, separando tokens novos dos reaproveitados do cache.
- **Quem executa pelo uso:** ChatGPT esgotado, Claude executa; Claude esgotado, ChatGPT faz tudo; os dois, o pedido fica guardado com a hora em que volta. Se o limite acabar no meio, a outra IA assume.
- **Manual:** vai só o índice das seções com as linhas; a IA lê o trecho que precisar, numa cópia temporária.
- **O que o sistema faz sozinho:** confere o Git antes (para se houver alteração de outra pessoa), roda `check`, `test` e `build` do projeto, confere a página no Edge sem janela em quatro larguras, faz commit arquivo por arquivo com o HANDOFF junto, procura chaves antes, envia sem força, avisa quando o projeto publica sozinho. Teste falhou: não envia. Desfazer cria um commit contrário. Dependência nova aparece com nome e motivo e é instalada com um clique.
- **Tela:** uma linha por etapa, tempo e Cancelar (preserva o que foi feito e lista os arquivos). Fechar a janela não cancela: o servidor espera a tarefa terminar e o resultado fica na conversa. No fim, o relato em quatro partes, sem código, com Abrir (a página do projeto) e Abrir pasta.

## Arquivos e pastas

Cria arquivos e organiza pastas do computador, igual para qualquer IA. A IA só devolve conteúdo ou plano; quem grava, cria e move é o INTEGREX.IA.

- **Pastas liberadas:** na primeira abertura, uma tela lista Documentos, Área de Trabalho, Downloads e `C:\projetos claude` (caminhos reais do Windows, inclusive OneDrive) e permite acrescentar outras pelo seletor do Windows. Depois disso não pergunta de novo; muda em Configurações → Pastas liberadas. Windows, programas, AppData, raiz de disco, senhas e chaves, perfis de navegador, a pasta do sistema e os dados do Claude e do Codex nunca são liberados.
- **Criar pelo chat:** "salve isso em Documentos", "crie um arquivo com esta copy", "monte uma planilha". A mesma chamada recebe o formato combinado e o sistema grava direto, sem confirmação: .md, .txt, .html, .csv (ponto e vírgula, UTF-8 com BOM, sem virar fórmula) ou .json, até 20 por resposta, sem sobrescrever (nome repetido ganha número). Sem pasta citada, usa a última da conversa ou `Documentos\INTEGREX.IA`. A resposta mostra os arquivos com Abrir, Abrir pasta e Desfazer (que manda para a Lixeira).
- **Organizar:** "organize a pasta Downloads". Só nomes, tipos, tamanhos e datas vão para a IA, até 500 itens. O sistema confere o plano (cada item existe, aparece uma vez, fica dentro da pasta, sem dois destinos iguais), mostra o antes e depois com o botão Organizar (dá para desligar nas configurações) e pula o que estiver aberto ou protegido. Pastas de projeto são movidas inteiras ou deixadas. Pasta sincronizada com a nuvem recebe aviso.
- **Nunca apagar:** cada operação grava um registro em `dados/operacoes/` antes de começar; Desfazer devolve tudo ao lugar, mesmo depois de fechar o sistema, e só mexe no que não mudou. Operação interrompida: ao abrir, o sistema oferece terminar ou desfazer.

## Ver arquivos no aplicativo

- **Painel** à direita da conversa, com divisória que arrasta; no estreito, cobre a conversa e fecha com Esc. Abre sozinho quando a IA ou o Dev cria algo que dá para ver, sem roubar o foco de quem está escrevendo; "Ver aqui" reabre. Barra só com ícones: abrir no programa padrão, abrir pasta, atualizar, tela cheia, fechar e, no site, largura de computador e de celular. Vários arquivos viram abas.
- **O que mostra:** site e HTML funcionando com os arquivos da pasta; PDF no leitor do Edge; CSV em tabela com cabeçalho fixo e números alinhados; XLSX lido no servidor sem biblioteca (abas, valores, larguras, datas e dinheiro; fórmulas pelo último valor salvo, gráficos e macros com aviso; até 5.000 linhas na tela); Markdown, texto e JSON formatados; imagens com zoom. Outros tipos: nome, tamanho e abrir no programa padrão. Projeto que precisa de servidor mostra a versão montada em `dist` ou o último print, com aviso; nenhum servidor de projeto é ligado sozinho.
- **Criar PDF e planilha:** PDF a partir de HTML simples, num modelo A4 sem data nem endereço no rodapé, impresso pelo Edge sem janela. XLSX com abas, cabeçalho em destaque, larguras, datas, dinheiro e fórmulas de uma lista permitida (soma, média, contagem e as quatro operações). Seguem as regras da 08a. Com um arquivo aberto, "mude o título" ou "acrescente uma coluna" altera esse arquivo e guarda a versão anterior ao lado; Desfazer devolve.
- **Segurança:** cada prévia tem um código aleatório, vale só para aquele arquivo ou pasta e expira ao fechar; `.env`, `.git` e chaves nunca são servidos. Site em `iframe` com `sandbox="allow-scripts"`, sem `allow-same-origin`, e resposta com CSP isolada, sem conexões e sem internet (um botão libera só naquela visualização). PDF como `application/pdf` com `nosniff`; SVG só em `<img>`.
- **Leveza:** o painel e cada leitor só carregam ao abrir e são descartados ao fechar; a página inicial não muda.

## Agente de E-mail

Mostra num lugar só o que precisa de atenção nas quatro contas, sem entrar nelas. Nasce desligado: o Alisson liga seguindo `docs/LIGAR-EMAIL.md`.

- As contas reais encaminham uma cópia para um Gmail novo, usado só pelo sistema, que entra nele por IMAP com senha de app (confirmado na ajuda do Google em 24/12/2026). A senha é digitada na tela e guardada cifrada pela proteção do Windows; botão para desligar e apagar.
- Leitura só ao clicar em Atualizar (ou ao abrir, se ligado), só mensagens novas, no máximo 60 por vez, com aviso se houver mais. Sem imagens, links ou anexos.
- Propaganda e newsletter (pelos cabeçalhos) e remetentes marcados "sempre ignorar" vão para Ignorar sem IA. Para a IA vai um lote com remetente, assunto, data e até 300 caracteres limpos; a resposta tem formato fixo e item inventado é descartado.
- Tela com Responder, Pagar ou resolver, Só saber e Ignorar, contador, conta de origem, "Desconfie" com motivo, hora da última leitura e tokens. Cada item: Abrir e-mail, Já resolvi, Sempre importante e Sempre ignorar.

## Agentes

Arquivos `.md` em `dados/agentes/`, com nome, descrição, IA e instruções. Aparecem no seletor. Os exemplos genéricos ficam em `exemplos/agentes/`. Um agente com jeito próprio de falar leva `Tom: próprio` no cabeçalho (ou `tom: proprio` no formato com `---`), e então o tom de voz pessoal não vai junto.

## O que fica onde

| O que | Onde | Vai para o GitHub? |
|---|---|---|
| Código, design system, exemplos, HANDOFF | pasta do projeto | sim, público |
| Conversas, preferências, regras, agentes pessoais, tom de voz e respostas salvas | `dados/` | não |
| Fila, relatórios e prints | `referencias/` e `relatorios/` | não |
| Texto de cada pedido | enviado à Anthropic, à OpenAI ou às duas | não |

## Fora da primeira versão

Anexos, pesquisa na internet, geração de imagens, criação de arquivos e acesso pelo celular. Anexos são os primeiros da lista para depois.

## Pronto quando

O Alisson usar no dia a dia por uma semana.

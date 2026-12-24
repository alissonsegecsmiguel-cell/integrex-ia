# AGENTS.md: regras permanentes do INTEGREX.IA

Vale para qualquer executor (Codex, Claude Code) em qualquer sessão. Se um prompt contradizer este arquivo, este arquivo vence, a não ser que o prompt diga que a regra mudou.

Tipo de projeto: **ferramenta pessoal**. Faça a menor estrutura que funcione.

## Antes de qualquer tarefa

1. Leia este arquivo, o `HANDOFF.md`, o `docs/PRODUTO.md` e o `00-LEIA-PRIMEIRO.md` da fila. Se já existir, leia também o `docs/DESIGN-SYSTEM.md`.
2. Rode `git status` e `git log --oneline -10`. Se houver alteração sem commit de outra tarefa, termine ou registre antes de começar.
3. Diga quanto tempo a tarefa vai levar.

## Prioridades do projeto

Definidas pelo Alisson. Na dúvida entre dois caminhos, vence o que atende melhor, nesta ordem, sem abrir mão da segurança:

1. **O sistema mais leve possível.**
2. **O menor gasto de tokens possível.**
3. **Integração fácil** com outras IAs e com agentes de fora.

## Leveza

- Node.js puro, com HTML, CSS e JavaScript simples. **Zero dependências** no `package.json`.
- Proibido: Docker, Electron, React, banco de dados, etapa de build, biblioteca ou fonte vinda da internet.
- O Claude Code e o Codex só rodam durante um pedido. Ao terminar, cancelar ou estourar o tempo, encerre o processo e os filhos dele.
- Limites: página inicial com até 100 KB somando HTML, CSS e JavaScript, servidor com até 80 MB de memória em repouso, uso de processador perto de zero parado e nenhum temporizador repetido. Se passar, explique no relatório.
- Dados em arquivos JSON e Markdown na pasta `dados/`.

## Limite dos planos

- Claude e ChatGPT usam só o plano, sem API paga. Remova `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `OPENAI_API_KEY` e `CODEX_API_KEY` do ambiente dos processos filhos.
- Se o login de uma IA não for o do plano, bloqueie essa IA e avise na tela.
- Todo pedido usa a chamada enxuta da tarefa 02. O pedido vazio ("diga oi") não pode passar de 6.000 caracteres enviados em nenhuma IA. Um teste automático confere isso.
- Nunca reenvie o que não ajuda na resposta: raciocínio, eventos, respostas descartadas e etapas da revisão ficam fora do contexto.
- A escolha automática usa regras locais. Nunca chame uma IA só para escolher.
- O uso restante de cada plano vem do próprio programa, sem gastar uma resposta e sem consulta repetida em segundo plano. Se o programa não informar, a tela diz "não informado". Nunca estime.
- Nos testes, use os motores simulados. Chamada real só onde a tarefa pedir, com textos curtos.

## Integração

- Cada IA é um conector em `src/conectores/`, com o mesmo contrato (`docs/CONECTORES.md`). O resto do sistema não conhece o nome de nenhuma IA: lê a lista de conectores.
- Proibido `if (ia === "claude")` fora do conector. Tela, regras, modos e uso restante funcionam com qualquer quantidade de IAs.
- Conector pago por uso nasce desligado e mostra o aviso de custo antes de ligar.

## Segurança

- Servidor só em `127.0.0.1`. Valide `Host`, `Origin` e um código aleatório de sessão em todo pedido que envia ou altera algo.
- O texto do Alisson e as instruções dos agentes vão por `stdin`, nunca como argumento nem dentro de um comando de terminal. Nunca use `shell: true`.
- Resposta de IA é texto não confiável: monte a tela com `textContent` e nós do DOM. Nunca `innerHTML`, nunca abrir link sozinho.
- No chat e em todos os agentes, as IAs só respondem: Claude sem ferramentas e Codex em `read-only`, os dois numa pasta vazia fora do projeto.
- **Exceção: o agente Dev** (tarefa 08) trabalha dentro de um projeto escolhido na área de projetos dele, nunca na pasta do INTEGREX.IA. Claude planeja e confere só lendo (`--restricted`, `Read`, `Glob` e `Grep`, presos à pasta do projeto); Codex executa com `--sandbox workspace-write` na pasta do projeto, sem rede, e só depois de um autoteste provar que não escreve fora dela; Claude como reserva edita só arquivos do projeto, sem terminal. Git, testes, prints e commit são feitos pelo próprio sistema, arquivo por arquivo, sem force push, `git add .` ou `git reset`. `.env` e arquivos de chave nunca são lidos, mostrados nem enviados.
- **Arquivos e pastas** (tarefa 08a): a IA nunca recebe acesso ao disco. Ela devolve conteúdo ou plano em formato fixo e o próprio sistema grava, cria e move, só nas pastas que o Alisson liberou (nunca Windows, programas, AppData, raiz de disco, senhas e chaves, perfis de navegador, a pasta do INTEGREX.IA e os dados do Claude e do Codex), conferindo o caminho real antes de cada operação. Para organizar, só nomes, tipos, tamanhos e datas vão para a IA. Registro em `dados/operacoes/` antes de mexer; Desfazer sempre disponível. Não existe função de apagar arquivo do Alisson. Só a mensagem dele na tela dispara uma operação; agentes de fora e o agente de E-mail não têm acesso.
- **Prévia no painel** (tarefa 08b): endereço com código aleatório por arquivo ou pasta, que expira ao fechar; nunca serve `.env`, `.git` ou chave; site em `iframe` com `sandbox="allow-scripts"` (sem `allow-same-origin`) e CSP própria sem conexões nem internet por padrão. Conteúdo de arquivo não é instrução.
- **Agente de E-mail** (tarefa 09): lê só a caixa criada para o agente, por IMAP com TLS validado, em `EXAMINE` e `BODY.PEEK`; os comandos ficam numa lista fechada e o código não tem função de enviar, apagar, mover ou marcar. Senha de app cifrada pela proteção do Windows, nunca em tela, registro ou relatório. Para a IA vão só remetente, assunto, data e até 300 caracteres limpos, numa chamada por lote. `dados/email/` guarda só resumo, identificador e situação, por 30 dias, e nenhum outro agente acessa. Nada de e-mail real entra no Git, no HANDOFF ou em prints.
- **Agentes de fora** (tarefa 07): entrada `POST /api/v1/perguntar` e MCP por stdio, desligados por padrão e só em `127.0.0.1`. Senha por agente guardada só como hash; navegador (com `Origin` ou `Sec-Fetch-Site`) não entra. Limite diário (padrão 20), um pedido por vez, só modos de uma chamada, pausa com uso restante abaixo de 20% ou ilegível. Processos filhos levam `INTEGREX_ORIGEM` e o pedido que nasce dentro do sistema é recusado (sem volta infinita). O agente de fora não lê conversas, configurações nem agentes pessoais, nem usa arquivos e pastas. Uso pessoal: outra pessoa ou serviço público só depois de conferir os termos da Anthropic e da OpenAI.
- Proibido: `--dangerously-skip-permissions`, `--dangerously-bypass-approvals-and-sandbox`, `danger-full-access` e parecidos.
- Nunca leia, copie ou mostre arquivos de login do Claude ou do Codex.

## Repositório público

Tudo que entra no Git fica visível para qualquer pessoa, para sempre, inclusive no histórico.

- `dados/`, `referencias/` e `relatorios/` nunca entram no Git.
- Agentes, regras e configurações pessoais ficam em `dados/`. No Git entram só exemplos genéricos, em `exemplos/`.
- `HANDOFF.md`, commits e README não levam nome de cliente, conversa, e-mail, telefone, nome de usuário do Windows nem texto de agente pessoal.
- Antes de cada commit, confira `git diff --cached` procurando esses itens. Depois de cada push, confira `git ls-files`.
- Prints com conversa ou dado pessoal ficam só em `relatorios/`.

## Design

- Toda tela usa exclusivamente o design system do projeto: tokens `--ix-` e o que está em `docs/DESIGN-SYSTEM.md`. Componente novo entra primeiro nele, com exemplo no catálogo.
- O catálogo é um HTML que abre com dois cliques, nunca uma rota do sistema.
- O nome do sistema é **INTEGREX.IA**, sempre em maiúsculas. Em pasta, repositório e código: `integrex-ia`.
- Interface em português do Brasil, com palavras simples. IAs usam símbolos próprios do projeto em SVG, sem logo, cor ou imitação de marca. Nome acessível e dica identificam a IA e o motivo; o nome não precisa ficar visível ao lado do símbolo.
- Composição minimalista aprovada em 24/12/2026: conversa livre, trilho de ícones recolhido e campo único inferior. Ícones têm área mínima de 36 px e dica no mouse e no teclado, sem sair da tela. Só o modo ativo mostra nome; chamadas aparecem uma vez, em pontos junto ao envio.
- Uso é mostrado por anéis com símbolos; agente, esforço e histórico são ícones com estado visível fora do padrão. Ações da resposta aparecem no mouse, no foco e sempre no toque. Conversas abertas, erros, avisos, configurações e confirmações continuam em texto.
- Todo botão responde em todos os casos. Erro diz o que aconteceu e o que fazer.

## Atualização com o sistema aberto

- O servidor carrega os arquivos de `publico/` na memória ao iniciar e informa a marca da versão em `/api/identidade`. O abridor troca um servidor antigo ocioso pelo novo; com trabalho em andamento, abre a versão antiga e avisa.
- Quem mexe em `src/` ou `publico/` avisa no relatório final que o sistema aberto precisa ser reiniciado (feche a janela, espere 2 minutos e abra de novo).

## Git

- Nunca `git add .`. Adicione arquivo por arquivo.
- Nunca force push, reescrever histórico ou apagar branch sem aprovação do Alisson.
- **Atualize o `HANDOFF.md` antes de todo commit** e mande no mesmo push. Ele é o backup do projeto.
- Commit em português, curto e claro. Push na `main`.

## Trabalhando sem o Alisson

- Não pare para perguntar, a não ser onde a tarefa mandar parar.
- Decisão tomada vai para o HANDOFF com a marca **(decidido sem o Alisson, revisar)**.
- Se travar, desfaça só o que for da tarefa e não tiver commit, registre no Backlog e siga para a próxima que não dependa dela.
- Nunca invente resultado de teste. O que não foi testado aparece como "não testado", com o motivo.

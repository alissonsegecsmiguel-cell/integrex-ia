# HANDOFF: INTEGREX.IA

Memória oficial do projeto. Atualize antes de todo commit. O repositório é público: nada pessoal aqui.

## Em andamento

Tarefas **01 a 05, 02a, 03a, 04a e 05a concluídas** em 24/12/2026. Tarefa **08** pedida pelo Alisson em seguida, com autorização para o agente Dev criar projetos e fazer commit dentro dos limites da tarefa. Pendente: teste real do ChatGPT na tela (limite de 5 horas do plano esgotado até as 14:37 durante toda a rodada).

**Aprovação registrada:** em 24/12/2026, o Alisson aprovou expressamente a composição de `referencias/visual-2026-12-24/prototipo-minimalista.html`. A 03a usa essa referência de organização, espaços e leveza, reconstruída com o design system. Essa aprovação é do protótipo; a composição do catálogo reconstruído também foi aprovada expressamente em 24/12/2026, no pedido de execução da 04.

Complemento solicitado da **tarefa 02 concluído** em 24/12/2026, em commit adicional, sem reescrever o histórico já enviado. Naquela entrega, 02a e interface real da 04 ainda não tinham sido iniciadas.

Correção de prioridade da **tarefa 02 concluída** em 24/12/2026: nenhuma chamada do Codex força `service_tier="fast"`. Teste específico protege o `exec`, incluindo modelos e esforços diferentes.

Ajuste de continuidade da **tarefa 02 concluído** em 24/12/2026: sem regra ou com empate, o Automático mantém a IA da última resposta final; regra vencedora pode trocar levando o contexto recente. Sem mudanças visuais; naquele momento, 02a e 04 ainda não tinham sido iniciadas.

## Concluído

- Base Node.js sem dependências. Git na branch `main`, remoto público e autor local com endereço `noreply`.
- Conferência por `scripts/conferir-motores.mjs` e `CONFERIR-MOTORES.bat`: versões, caminhos reais, opções, login e uma chamada curta por IA, limitada a 90 segundos.
- Processos sem shell, texto por stdin, ambiente sem chaves de API e encerramento da árvore ao receber o resultado, cancelar ou esgotar o prazo.
- Na conferência da tarefa 01, login dos dois programas classificado como **plano**; as chamadas não retornaram a resposta curta esperada. O resultado posterior está nos itens da tarefa 02. Registro local em `relatorios/fila/01-relatorio.md`.
- Tarefa 02: servidor em `127.0.0.1:5190`, proteção de Host, Origin e sessão, resposta por NDJSON, cancelamento e rotas de dados. Persistência atômica sem sobrescrever exemplos já copiados.
- Complemento da 02: cada conversa é um JSON em `dados/conversas/`, criado apenas no primeiro envio válido e atualizado a cada resposta final, antes de confirmar o resultado à tela. Nome com data e início do pedido sem acentos ou caracteres especiais; criação exclusiva com sufixo em colisões, sem sobrescrever outra conversa. Erro ou cancelamento preserva o pedido, sem gravar resposta parcial como final.
- A lista de conversas usa somente nomes e datas dos arquivos, sem abrir seus JSONs; o conteúdo é carregado apenas ao selecionar uma conversa. Exclusão exige confirmação explícita e apaga só o arquivo indicado; alteração ou exclusão durante a resposta é bloqueada. O diálogo de confirmação na tela pertence à 04, ainda não implementada. Contrato documentado em `docs/CONVERSAS.md`.
- Contrato de conectores, regras locais, contexto limitado, modelos e esforço configuráveis. A terceira IA simulada aparece em regras, modos e uso apenas por entrar na lista de teste.
- `npm test`: 33 testes passaram, incluindo texto de 50 mil caracteres, UTF-8 dividido, erros, bloqueio de login, cancelamento da árvore, prazo, contexto, dados, portas e captura local. A captura mede 2.229 caracteres no Claude e 4.105 no Codex, sem chamada externa nem uso de login.
- Repouso medido com conectores simulados: 45,9 MB de memória e 0 ms de CPU no intervalo de um segundo. Sem temporizador repetido ou dependências.
- Chamada real da 02: Claude respondeu corretamente e informou tokens. ChatGPT não retornou resposta, sem tokens; o app-server entregou os dois limites do plano. `/usage` do Claude não entregou limites estruturados. Valores reais ficam somente no relatório local da 02. Nenhum PID rastreado sobrou.
- A pendência real do ChatGPT deixada pela 02 foi encerrada na 02a: os dois modelos responderam pelo plano, conforme os resultados abaixo. O diagnóstico continua disponível pelo `CONFERIR-MOTORES.bat`.
- Tarefa 03: tokens `--ix-`, componentes reutilizáveis, documentação e catálogo HTML independente em `docs/catalogo/design-system__integrex-ia.html`. Abre com dois cliques, sem servidor ou recursos externos; temas claro e escuro e cinco modos com conversas fictícias.
- Validação final: **35 testes passaram**. Catálogo de aproximadamente 78 KB. Navegador conferiu **40 cenários** (dois temas, quatro larguras e cinco modos), texto longo e código largo sem transbordamento, contraste mínimo observado de **4,98:1**, 68 controles por Tab, foco visível e interações. Sem erros de JavaScript ou pedidos externos. 24 prints e resultados detalhados somente em `relatorios/fila/`.
- A limpeza de uma pasta temporária do primeiro teste visual foi bloqueada pela revisão automática. Ficou fora do projeto, sem login ou dados pessoais. Os navegadores de teste foram encerrados; o diagnóstico passou a aguardar o fechamento antes da limpeza normal.
- Validação do complemento da 02: **39 testes passaram**, incluindo criação somente no envio, atualização do mesmo arquivo, colisões simultâneas, lista sem ler conteúdo e exclusão confirmada e isolada. Captura local: 2.229 caracteres no Claude e 3.946 no Codex. Sem novas chamadas reais às IAs; confirmação na interface não testada porque a 04 não foi autorizada. Relatório local em `relatorios/fila/02-complemento-relatorio.md`.
- Correção de prioridade da 02: o `exec` já estava sem `service_tier`; acrescentado teste que exige sua ausência, preserva `--ignore-user-config` e confere esforço padrão `low`. Removido o ajuste de `login status` e `app-server`: a conferência do login funcionou sem ele, e a consulta de uso retornou dois limites sem deixar processos rastreados. Economia de tokens tem prioridade sobre velocidade. **40 testes passaram**; nenhuma nova geração real foi solicitada. Relatório local em `relatorios/fila/02-prioridade-relatorio.md`.
- Continuidade do Automático: consulta a última resposta final útil no JSON selecionado; erro, parcial, descarte e etapa de revisão não mudam a referência. Empate ou ausência de regra mantém essa IA e informa exatamente "continuando a conversa". Regra vencedora troca normalmente, enviando o contexto recente com os limites existentes. Conversa nova usa a primeira IA da lista, Claude na configuração atual. A atualização da conversa preserva o identificador de quem respondeu.
- Validação da continuidade: **44 testes passaram**, incluindo a sequência código → seguimento no ChatGPT → copy no Claude com histórico e outra conversa nova no Claude. Empate, terceira IA, escolha manual, erro, etapas descartadas e pedido sem histórico também cobertos. Sem nova geração real; motivo validado no evento da API e no JSON salvo, não na interface real ainda não autorizada. Relatório local em `relatorios/fila/02-continuidade-relatorio.md`.
- Tarefa 02a: Codex 0.180.0 confirmado, sem atualização pelo executor. Modelos explícitos e configuráveis por esforço: Econômico `gpt-6-luna`/`low`, Caprichado `gpt-6.2-sol`/`high`. Configuração antiga, com um modelo por IA, continua aceita. Sem prioridade rápida; `read-only`, aprovação `never`, pesquisa e subagentes desligados.
- Catálogo em `dados/codex-catalogo.json`, fora do Git, só com os modelos usados, `tool_mode` e `apply_patch_tool_type` nulos. Cache refeito quando a versão ou os modelos mudam. Captura ajustada: Luna **5.007** e Sol **5.905** caracteres, sem ferramentas; sem catálogo ajustado, **12.994** e **13.892** caracteres. Claude permanece em **2.229**. Os dois modelos ficaram abaixo de 6.000, sem precisar da exceção de tamanho da tarefa.
- Duas chamadas reais curtas na 02a, ambas aprovadas pelo diagnóstico: Luna respondeu "oi", entrada **704**, saída **5**, cache lido **0**; Sol respondeu "oi", entrada **846**, saída **5**, cache lido **0**. Luna totalizou **709** tokens, aproximadamente **79,4%** abaixo dos 3.439 informados como comparação da chamada comum. Nenhuma geração real no Claude nesta tarefa; o resultado "oi" da 02 foi preservado como evidência anterior. Nenhum processo rastreado restante após as chamadas e a leitura de uso.
- Consulta de uso na versão nova retornou os dois limites reais do plano; valores apenas no relatório local. Novos erros para modelo indisponível no plano e programa desatualizado. Conferência pelo `.bat` mostra mensagem original saneada, até 300 caracteres, sem e-mail, código ou chave. **54 testes passaram**, incluindo diagnóstico, catálogo/versionamento, modelos configuráveis, continuidade e arquivos por conversa. Sem alteração visual. Relatório local: `relatorios/fila/02a-relatorio.md`.
- Tarefa 03a: protótipo aberto no navegador antes de programar. Catálogo reconstruído com trilho recolhido, conversa sem moldura/cabeçalho e campo único inferior. Removidas as três caixas de opções, barras de uso e contagem duplicada. Mantidos tokens `--ix-`, cores, temas e fonte local; 25 ícones SVG próprios, seis símbolos de IA, anéis de uso, dicas no mouse e teclado, pontos junto ao envio e sinais para opções fora do padrão.
- Catálogo abre direto na demonstração minimalista, com os cinco modos; Configurações → Ver catálogo de componentes abre o índice numerado e os exemplos. Lateral sobreposta com nomes, Esc, contenção e retorno do foco. Cópia, salvamento, refazer, preferência, revisão e confirmação de excluir funcionam só na demonstração, sem dados reais. Textos são montados por DOM, sem interpretar HTML.
- Validação da 03a: **55 testes passaram** e **40 cenários visuais** (dois temas, quatro larguras e cinco modos), com **20 comparações lado a lado** do protótipo e da reconstrução. Trilho, posição esquerda/topo e altura do campo coincidem nas 20 referências. Texto longo e código largo sem alargar a tela; dicas limitadas às bordas, controles de pelo menos 36 px e foco visível. Menor contraste de texto observado nas telas: **6,04:1**. Sem erros de JavaScript ou pedidos externos. HTML de aproximadamente **50 KB**, sem dependências ou novas chamadas reais às IAs.
- Comparação visual corrigiu o deslocamento dos símbolos, o trilho e a quebra da barra no celular e o nome da revisão antes truncado. Prints novos dos cinco modos em 1440 e 390 px, nos dois temas, além de lateral, dicas e toque, ficam somente em `relatorios/fila/prints/03a/`. Resultado detalhado em `relatorios/fila/03a-verificacao.json`; relatório em `relatorios/fila/03a-relatorio.md`.
- Tarefa 04: cores do protótipo nos tokens (fundo claro quente, escuro grafite, símbolos de IA preenchidos, ChatGPT verde-azulado, Claude ameixa, enviar na cor do texto, borda do campo suave em repouso e forte no foco), aplicadas à tela e ao catálogo. Dois prints lado a lado (claro e escuro, 1440 px) em `relatorios/fila/prints/04/`.
- Tela real em `publico/` (`index.html`, `app.mjs`, `ui.mjs`, `formatar.mjs`), só com o design system: trilho com conversas, nova conversa e configurações; conversa livre; campo único com Enter para enviar e Shift + Enter para quebrar linha; modos, agente, esforço, histórico e pontos de chamadas ao lado do envio. Página inicial com cerca de 57 KB.
- Modos em `src/modos.mjs`: Automático com motivo e regra; IA escolhida; Os dois/Comparar em paralelo com "Preferi esta" em `dados/preferencias.json`; Um faz, o outro revisa, com crítica de até 8 pontos, versão final aberta e etapas recolhidas, preservando a primeira resposta com aviso se a revisão falhar. Com mais de duas IAs, "Os dois" vira "Comparar". Agente define a IA só no Automático.
- Refazer com a outra IA mantém a resposta anterior e não a envia como contexto. Conversas: criar, abrir, renomear (sem sobrescrever outro arquivo) e apagar com confirmação. Salvar resposta grava só o texto em `dados/salvos/`, nome validado, `.md` ou `.txt`, sem sobrescrever, com "Abrir pasta" só para essa pasta; incluído no catálogo e no `docs/PRODUTO.md`.
- Configurações: mensagens de contexto, tempo limite por chamada (1 a 300 s), tema e modelo de cada IA (Claude `sonnet`; ChatGPT com os padrões editáveis). Situação das IAs conferida ao abrir, sem bloquear a outra IA. Uso restante nos anéis das conversas e aviso abaixo de 20% perto do campo, sem atrasar abertura ou envio.
- Resposta formatada sem biblioteca, com nós do DOM: parágrafos, títulos, listas, negrito, tabela, link com endereço visível e código com Copiar. Resposta com `<script>` e `<img onerror>` aparece como texto e não executa.
- Processos filhos não herdam marcas de sessão de um Claude Code que tenha iniciado o servidor; antes disso, a captura local falhava quando rodada de dentro dele.
- Corrigida a dica que sumia depois de fechar um diálogo, achada pela verificação visual.
- Validação da 04: **83 testes passaram**. `npm run verificar:app` (novo) conferiu a tela real com IAs simuladas em **40 cenários** (cinco modos, 1440, 1024, 760 e 390 px, dois temas): sem transbordamento, contraste mínimo **6,21:1**, sem erros de JavaScript e sem pedidos externos; também falha isolada na comparação, cancelamento, salvar com abrir pasta, refazer, preferência, conversas e configurações. Catálogo: 40 cenários, contraste mínimo **5,2:1**. 21 prints em `relatorios/fila/prints/04/`.
- Teste real da 04: **7 chamadas** (limite 8), nenhum processo restante. Claude respondeu no Automático, no modo Claude, na comparação e na primeira etapa da revisão. ChatGPT recusou as três chamadas com "limite do plano"; a leitura de uso confirmou o limite de algumas horas esgotado. A tela tratou isso como previsto: a comparação manteve a resposta do Claude e a revisão preservou a primeira resposta com aviso. **ChatGPT não testado no real nesta tarefa**, por limite do plano.
- Tarefa 04a: uso do Claude lido por `get_usage` (`initialize` e `get_usage` com `skip_behaviors` pelo stdin, sem mensagem de usuário, processo encerrado ao receber). Caminho antigo do `/usage` removido. Escalas conferidas no Claude Code 2.1.296: `get_usage` de 0 a 100 com `resets_at` ISO ou nulo; `rate_limit_event` de 0 a 1 com `resetsAt` em segundos, atualizando só a janela recebida.
- Leitura padronizada em `src/uso.mjs` (único lugar que converte usado em livre, arredonda para baixo, nomeia a janela pela duração e define o nível) e textos em `publico/uso-texto.mjs`. Anel por IA no trilho, dica em linhas ("5 horas", "Semana"), painel único com todas as IAs e botão que atualiza todas, níveis âmbar (10–19%), vermelho com "perto do fim" (<10%) e símbolo riscado em 0%. Tokens novos `--ix-erro-inverso` e `--ix-aviso-inverso` para a dica de fundo invertido. Catálogo atualizado.
- Corrigido o cache de uso, que devolvia vazio para leituras simultâneas.
- Validação da 04a: **91 testes passaram** (dois limites, um só, nulos, indisponível, formato inesperado, demora, evento parcial, níveis em 20/19/10/9/0%, mesma entrada nas duas IAs com textos iguais, virada do dia, troca da janela apertada). `npm run verificar:uso` (novo): 16 cenários com três IAs simuladas, dica dentro da tela, contraste mínimo **5,44:1**, sem erros ou pedidos externos; 16 prints em `relatorios/fila/prints/04a/`. Tela (`verificar:app`) e catálogo continuam aprovados.
- Uma consulta real do uso do Claude: **2,4 s**, as duas janelas informadas, sem resposta gerada e sem processo restante. Valores apenas no relatório local. Comparação visual com o `/usage` aberto no Claude Code: não feita pelo executor (comando interativo); fica para o Alisson conferir.
- Tarefa 05: `ABRIR-INTEGREX.bat` e `scripts/abrir.mjs` abrem o sistema numa janela própria do Edge (`--app`), ou no navegador padrão sem Edge. Se o servidor já estiver aberto, não inicia outro: traz a janela pelo título ou abre uma nova. Erro (porta ocupada por outro programa, servidor sem resposta) aparece numa janela simples com o que fazer.
- `CRIAR-ATALHO.bat` (`scripts/atalho.mjs`) cria o ícone "INTEGREX.IA" na área de trabalho, com imagem própria (`publico/integrex.ico`, gerada por `scripts/gerar-icone.mjs`), e registra `integrex` e `ia` no Win + R em `App Paths` do HKCU, só para o usuário atual, sem administrador, sem VBScript e sem mudar a política do PowerShell. Confere antes se o nome já existe e nunca sobrescreve o que não é do projeto. `REMOVER-ATALHO.bat` desfaz só o que aponta para esta pasta. Funcionou com a área de trabalho numa pasta acentuada do OneDrive.
- Servidor aberto pelo ícone (`--janela`) encerra 2 minutos depois de a última janela fechar, nunca durante uma resposta. O sinal é a conexão de presença aberta pela página (`/api/presenca`), com um único temporizador. Sem janela nenhuma depois de abrir, também encerra em 2 minutos. `npm start` continua sem fechar sozinho. A página reconecta ao voltar (foco, rede, aba visível) ou explica como reabrir.
- Medições reais (24/12/2026, sistema aberto pelo Win + R): servidor em repouso **46,4 MB** e **0 ms** de CPU em 10 s parado; pico do servidor durante um pedido ao Claude **52 MB**, processo do Claude Code **276,4 MB** (programa externo, encerrado ao fim). Página conectada **2,8 s** depois do comando (3,3 s na primeira abertura, com o Edge frio); servidor pronto em 0,4 s. Janela: Edge com 11 processos e **665,7 MB** no total, quase tudo a base do próprio navegador. Página inicial com cerca de 64 KB. Pedido ao ChatGPT não medido (limite do plano).
- Prova final: com o sistema fechado, o comando do Win + R (`integrex`) abriu a janela, a página carregou, as duas IAs apareceram prontas e o Claude respondeu "ok" em 3,1 s (conversa de teste apagada em seguida). Abrir de novo com `ia` e com `integrex` não criou outro servidor. Depois de fechar a janela, o servidor encerrou sozinho em cerca de 2 minutos, sem processos restantes. Print da janela em `relatorios/fila/prints/05/`.
- Revisão final: tabela "Item | Feito? | Prova" do `docs/PRODUTO.md` em `relatorios/fila/05-revisao-produto.md`. Busca no histórico inteiro do Git: só o endereço `noreply` do GitHub como autor e e-mails fictícios de teste; nenhum caminho de usuário real, telefone, chave ou arquivo de `dados/`, `relatorios/` ou `referencias/`.
- Validação da 05: **95 testes passaram** (4 novos de presença e fechamento). `verificar:app`, `verificar:uso` (agora com a mensagem de sistema fechado) e `verificar:catalogo` aprovados.
- Tarefa 05a: campo com foco tem uma borda só (a de fora fica mais forte, o texto sem caixa própria), igual ao protótipo em 1440 e 390 px nos dois temas. O anel solto perto do campo virou a linha `.ix-aviso-uso` ("ChatGPT esgotado, volta às 14:37 · Usar Claude"), na cor do nível, só para IAs que o modo atual pode usar. No Automático, se a regra apontar para uma IA esgotada, o sistema pergunta antes de enviar (rota local `/api/previsao`, sem chamar IA) e nunca troca sozinho. Ícones novos: lápis para renomear e ordem para participantes, no lugar do de duas colunas repetido. README com o aviso do botão laranja: vem da extensão LanguageTool instalada no Edge (confirmado pelos arquivos dela), com o passo a passo para desligar só no INTEGREX.IA; nenhuma configuração do navegador foi alterada.
- Validação da 05a: **96 testes passaram**. `verificar:uso` com campo em foco, linha de uso por modo, nenhum anel fora da lateral e do painel e aviso antes de enviar; prints `campo-foco-*` e `prototipo-campo-foco-*` em `relatorios/fila/prints/04a/`. `verificar:app` e `verificar:catalogo` aprovados. Nenhuma chamada real.

## Decisões registradas

| Data | Decisão |
|---|---|
| 23/12/2026 | Ferramenta pessoal local para Windows, Node.js puro, sem banco, hospedagem ou dependências externas. |
| 23/12/2026 | Claude e ChatGPT usam o plano. Dados pessoais fora do Git, sem licença adicionada ao repositório. |
| 23/12/2026 | Cinco modos, Automático como padrão; seleção por regras locais. |
| 24/12/2026 | Nome INTEGREX.IA, repositório `integrex-ia`, pasta local preservada, tokens `--ix-`. |
| 24/12/2026 | Prioridades: leveza, economia de tokens e integração por contrato de conectores. |
| 24/12/2026 | Uso consultado ao abrir, após a resposta e por botão, sem consulta periódica. |
| 24/12/2026 | Git comum com repositório já criado, sem precisar do `gh`. |
| 24/12/2026 | Esforço Econômico como padrão; até seis mensagens e 12.000 caracteres de contexto. |
| 24/12/2026 | Ajuste solicitado: Automático mantém a IA da última resposta final quando não há regra ou há empate; só uma vencedora clara troca a IA. Sem referência anterior, usa a primeira IA da lista, atualmente Claude. A referência pertence ao JSON da conversa, não ao último pedido global do servidor. |
| 24/12/2026 | Se a IA anterior tiver sido removida da lista e não houver regra vencedora, pedir escolha explícita em vez de trocar silenciosamente para o padrão. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Claude usa `--system-prompt-file` para a instrução base estática; instruções do agente e pedidos continuam por stdin. `--tools` vazio, `--restricted` e `dontAsk` retiram ferramentas e negam permissões. O prompt vazio da 01 foi substituído após a captura mostrar o envio das instruções padrão. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Decisão inicial, substituída pela correção abaixo: Codex recebia `service_tier="fast"` no diagnóstico de login e app-server por rejeição da configuração global naquele momento. O envio já ignorava a configuração global sem forçar prioridade. Nenhuma configuração global foi alterada. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Correção solicitada: `codex exec` com `--ignore-user-config` nunca força prioridade rápida. Removido o ajuste também do login e app-server, pois ambos funcionaram sem ele nesta verificação. Só reconsiderar no `login status` se comprovadamente indispensável; nunca no `exec`. Configurações globais e arquivos de login não foram abertos nem alterados. |
| 24/12/2026 | 02a substitui a restrição antiga de versão: Codex 0.180.0, instalado pelo responsável, foi validado com os modelos pedidos e catálogo ajustado. O executor não atualizou programas nem acessou arquivos de login. |
| 24/12/2026 | Gerar o catálogo a partir dos metadados incluídos no binário (`debug models --bundled`), evitando atualização de metadados pela rede. Reutilizar o arquivo só enquanto versão e modelos coincidirem. Fallback para catálogo normal é explícito na conferência, sem repetir automaticamente uma geração. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Rotas de envio da 02 executam uma IA; comparação e revisão ficam para a tarefa 04, conforme o limite desta rodada. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Arquivo de conversa usa data de São Paulo, até 40 caracteres normalizados do início do pedido e sufixos `--2`, `--3` em colisões. Sem índice adicional: título resumido da lista vem do nome do arquivo e data vem dos metadados; título completo fica no JSON selecionado. A atualização mantém o nome inicial. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Proposta visual em tons frios discretos, ação azul e seis cores de IA sem relação com marcas; fonte do sistema. HTML do catálogo incorpora os estilos de referência para funcionar sozinho, com teste de consistência. QA usa navegador instalado e perfil temporário, sem bibliotecas. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Composição do protótipo minimalista aprovada pelo Alisson: trilho de ícones, conversa livre e campo único. A proibição anterior de símbolos de IA foi substituída por símbolos SVG próprios, com nome acessível e dica, sem imitação de marca. |
| 24/12/2026 | Seguir também a adaptação do protótipo aprovado: trilho de 56 px no computador e 48 px no celular; manter bordas/cores do design system para contraste AA, sem reproduzir o transbordamento do protótipo em algumas capturas móveis. Catálogo abre na demonstração; índice acessível pelas configurações. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Na 04, conversas e uso ficam no diálogo do trilho (lateral sobreposta), como no protótipo aprovado, em vez de uma coluna fixa. Tempo limite configurável até 300 s, o teto de 5 minutos do produto. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Processos filhos removem as variáveis de sessão do Claude Code (`CLAUDECODE`, `CLAUDE_CODE_SESSION_*` e parecidas), mantendo ajustes do usuário como `CLAUDE_CODE_GIT_BASH_PATH`. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Na 04a, só as janelas `five_hour` e `seven_day` do Claude entram na leitura; as semanais por modelo ficam de fora para manter as mesmas colunas em todas as IAs. Dica: "(perto do fim)" abaixo de 10% e "(esgotado)" em 0%. Janela vencida some do cálculo do anel em vez de bloquear a outra. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Ícone sem terminal: o atalho chama `powershell.exe -WindowStyle Hidden -Command` com o Node e o `abrir.mjs`, atalho minimizado. Sem VBScript, sem arquivo `.ps1` e sem mudar a política de execução. Pode piscar minimizado na barra por menos de 1 s. O atalho é criado pelo objeto COM `WScript.Shell` do Windows (não é VBScript), com roteiro fixo em `-EncodedCommand`, porque `-Command -` ignora blocos de várias linhas. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Win + R: `App Paths` de `integrex.exe` e `ia.exe` apontam para um atalho na pasta `integrex-ia` dentro de `%LOCALAPPDATA%`, com o valor `IntegrexIA` marcando o dono. Trazer a janela usa `AppActivate` pelo título "INTEGREX.IA". **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Fechamento automático só quando aberto pelo ícone (`--janela`); também encerra se nenhuma janela conectar em 2 minutos. Ao abrir, a página mostra o uso já lido e espera a primeira leitura do servidor. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Na 05a, no Automático a linha de uso baixo aparece para qualquer IA abaixo de 20%, porque as regras podem escolher qualquer uma; o aviso antes de enviar vale só para IA esgotada. "Usar …" oferece a primeira IA em nível normal. **(decidido sem o Alisson, revisar)** |

## Quem pode o quê

Não há login no sistema local. As IAs só respondem, sem criar, alterar ou apagar arquivos. Nunca abrir arquivos de login dos programas.

## Infraestrutura

| Serviço | Situação |
|---|---|
| GitHub | Repositório público `integrex-ia`, inicialmente vazio, ligado como `origin`. |
| Node.js / Git | 24.16.0 / 2.54.0.windows.1. |
| Claude Code / Codex | 2.1.296 / 0.180.0. Claude aprovado na 02; ChatGPT aprovado na 02a com Luna e Sol pelo plano. Não atualizar automaticamente. |
| Hospedagem e banco | Não usa. |

## Pendências

- Teste real do ChatGPT na tela: ChatGPT sozinho, Os dois e Um faz, o outro revisa (não testado na rodada: limite de 5 horas esgotado até as 14:37).
- Conferir se o anel do Claude bate com o `/usage` aberto no Claude Code (diferença só de arredondamento).
- Repetir o teste real do ChatGPT na tela (uma pergunta no modo ChatGPT, uma em Os dois e uma revisão) quando o limite do plano renovar.
- Confirmar a divisão entre as IAs e decisões marcadas para revisão.

## Roteiro de teste do Alisson

1. Abra com Win + R, digitando `ia`, e pergunte algo sobre copy. Veja se foi para o Claude.
2. Peça uma correção de código. Veja se foi para o ChatGPT.
3. Use "Um faz, o outro revisa" num texto real, sem dados de clientes.
4. Envie um pedido e cancele no meio.
5. Feche, abra de novo e veja se a conversa continua lá.
6. Compare o uso restante com o que os aplicativos oficiais mostram.
7. Use sem ler nada e anote onde travou.

## Backlog

- Anexos (PDF, imagem, texto).
- Pesquisa na internet.
- Backup da pasta `dados/`, que não vai para o GitHub.

## Roteiro de teste atual

`npm test` usa conectores simulados, captura HTTP local com credenciais falsas e verificações do design system. `npm run medir` repete somente a captura local. `npm run verificar:catalogo` verifica o catálogo no navegador instalado e salva prints fora do Git. `npm run verificar:uso` confere anel, dica e painel de uso com três IAs simuladas. `npm run verificar:app` confere a tela real no navegador com IAs simuladas e salva prints fora do Git. Abrir no dia a dia: ícone INTEGREX.IA, Win + R com `ia` ou `integrex`, ou `ABRIR-INTEGREX.bat`. `npm start` inicia o servidor e a tela em `http://127.0.0.1:5190` sem fechar sozinho; `Ctrl+C` encerra o servidor e seus processos. O catálogo é aberto como arquivo, nunca por rota.

Conferência manual: dois cliques em `CONFERIR-MOTORES.bat` ou `npm run conferir`. Esse comando faz chamadas reais curtas.

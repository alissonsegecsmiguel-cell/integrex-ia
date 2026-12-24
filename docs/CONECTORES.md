# Conectores

Cada IA é criada por um arquivo em `src/conectores/` e acrescentada a `lista.mjs`. Servidor, regras, opções de modo e uso leem essa lista. O simulado demonstra uma terceira IA nos testes, sem entrar na lista de produção.

## Contrato

| Campo ou função | Retorno |
|---|---|
| `id`, `nome`, `tipo`, `cobranca` | Identificador estável, nome visível, `plano`, `api` ou `local`, descrição de custo. |
| `modelosPadrao`, `modelosConhecidos` | Tarefa 11h. `modelosPadrao`: `{ economico, caprichado }` (Claude `sonnet`/`opus`; ChatGPT `gpt-6-luna`/`gpt-6.2-sol`). `modelosConhecidos`: lista `{ id, nome }` com nomes simples ("Rápido", "Mais forte") para as Configurações, que também aceitam "Outro". |
| `apelidos` | Opcional (tarefa 11g). Outros nomes pelos quais o Alisson chama a IA (o ChatGPT tem `chat gpt`, `gpt` e `codex`). A troca pelo nome (`src/troca.mjs`) usa só `nome` e `apelidos` de cada conector, com erro de uma letra tolerado em nomes de 5 letras ou mais; nada de nome escrito fora do conector. |
| `situacao()` | `{ pronta, login?, erro? }`; erro contém `codigo` e `mensagem` com uma ação. |
| `trabalhar({ pasta, papel, prompt, sinal, esforco, modelos?, pastaExtra? })` | Opcional, para o agente Dev. `papel` é `planejar`, `executar` ou `conferir`. Roda o programa oficial dentro da pasta do projeto, com o pedido por stdin, e devolve `{ texto, tokens }` ou `{ erro }`. Planejar e conferir só leem; executar escreve só na pasta. `pastaExtra` é uma pasta só de leitura com a cópia do manual. |
| `testarProtecao()` | Opcional. Autoteste sem chamar o modelo: escrever na pasta precisa funcionar e fora dela precisa falhar. Reprovado, o conector não executa. |
| `responder({ instrucoes, mensagens, modelo, modelos?, esforco, sinal, tom?, agora? })` (o `esforco` já vem decidido: `economico` ou `caprichado`; no Caprichado, se o modelo forte falhar antes de qualquer texto, `modos.mjs` repete uma vez com o modelo do Econômico e esforço alto) | Iterador assíncrono: `{ tipo: 'texto', texto }`, seguido por `{ tipo: 'final', texto, tokens }` ou `{ tipo: 'erro', erro }`. `modelos` informa as escolhas configuradas por esforço. Nunca enviar raciocínio ou eventos internos. |
| `uso()` | Leitura com prazo de dez segundos, cache de um minuto e sem consulta periódica. Formato inesperado vira "não informado", nunca erro no chat. |
| `usoAtual()` | Cache imediato no formato único de `apresentarUso` (`src/uso.mjs`): `janelas` (5 horas, Semana e outras, cada uma com `nome`, `livre`, `renovaEm`, `estado`, `nivel`), `apertada`, `restantePercentual`, `nivel` e `lidoEm`. O conector entrega só `{ usadoPercentual, janelaMinutos, renovaEm }`; a conversão para "livre" (arredondada para baixo), o nome pela duração e os níveis ficam só em `src/uso.mjs`. Eventos parciais atualizam só a janela recebida. |

Tokens: `{ entrada, saida, cacheLeitura?, cacheCriacao? }`; `null` significa não informado. Limites: `{ nome, usadoPercentual, janelaMinutos, renovaEm, lidoEm }`. A leitura vencida pede atualização. Formato desconhecido nunca vira estimativa.

Conectores de plano bloqueiam login por API ou ausente. Conectores `api` permanecem desligados nesta versão: uma futura ativação deverá apresentar e exigir aceitação do custo. A lista genérica gera uma opção de modo por conector. Comparação e revisão serão executadas na tarefa 04.

## Processos e economia

Entrada de cada chamada, nesta ordem (tarefas 11f e 11g): instrução base fixa, bloco do tom de voz (quando houver), instruções do agente, histórico e, logo antes do pedido atual, a linha `Agora: quinta-feira, 24 de dezembro de 2026, 16:19 (horário do computador).`, montada na hora com o relógio e o fuso do computador (`linhaAgora` em `src/contexto.mjs`; `agora` aceita uma data, para testes). Assim o começo não muda entre pedidos e o cache reaproveita. A instrução base diz que a IA responde dentro do INTEGREX.IA, que troca de IA, arquivos, projetos e agentes são feitos pelo sistema e que, sem informação atual, ela diz que não sabe; frase e data somam até 400 caracteres. O Codex recebe a base só pelo `model_instructions_file` (`respostaCli` com `baseNaEntrada: false`), sem repetir no texto. O conector de API compatível manda base, tom e agente na mensagem de sistema e a data junto do último pedido. O Dev recebe a mesma linha de data no pedido. Mensagens marcadas `comando` (frase de troca de IA) ou `sistema` (aviso do próprio INTEGREX.IA) nunca vão para as IAs.

`processos.mjs` usa executável nativo ou Node com arquivo JS, nunca shell. Prompts e instruções do agente vão por stdin. Pasta temporária vazia fora do projeto, prazo de cinco minutos, cancelamento por sinal e encerramento da árvore ao receber resultado. O Claude fica sem ferramentas e nega permissões; Codex usa `read-only`, sem shell, pesquisa, aplicativos ou subagentes. As ferramentas internas residuais do Codex não recebem permissão adicional.

`contexto.mjs` seleciona mensagens finais e úteis; limite padrão de seis mensagens e 12.000 caracteres, cortando inteiras da mais antiga. O pedido atual, de até 50.000 caracteres, não é cortado. Instrução base única em `src/instrucao-base.md`. O Claude aceita `--system-prompt-file` na versão instalada; assim o texto base também não aparece nos argumentos.

`codex exec` usa `--ignore-user-config` e não envia `service_tier` nem força prioridade rápida. Economia de tokens vale mais que velocidade; esforço Econômico continua `low`. Login e consulta de uso também não recebem ajuste de prioridade; só reconsiderar no `login status` se comprovadamente indispensável para ler a situação do plano.

Codex mínimo: 0.180.0, atualizado manualmente. Modelo sempre explícito: `gpt-6-luna` no Econômico e `gpt-6.2-sol` no Caprichado, ambos configuráveis. Usa `--web-search disabled`, `--no-subagents`, `approval_policy="never"` e desliga também `code_mode_host`, `view_image`, `sleep_tool` e `multi_agent_v2`, mantendo `read-only`.

`catalogo-codex.mjs` gera `dados/codex-catalogo.json` a partir de `codex debug models --bundled`, preservando os metadados dos modelos usados e anulando `tool_mode` e `apply_patch_tool_type`. A versão e os modelos invalidam o cache. O caminho é passado por `model_catalog_json`, opção da [referência de configuração do OpenAI Docs](https://developers.openai.com/codex/config-reference/). Se uma conferência real reprovar o catálogo ajustado, o conector admite `criarCodex({ catalogoNormal: true })` para validar o catálogo normal com as mesmas proteções; não repete automaticamente a geração. Na 02a, os dois modelos passaram com o catálogo ajustado.

`npm run medir` captura somente pedidos locais com credenciais falsas e configuração temporária. Mede Claude e os dois modelos do Codex e exige até 6.000 caracteres por pedido, sem ferramentas. `--catalogo-normal` permite comparar a medição sem cortes; ultrapassar o teto nessa comparação é uma falha esperada. Não usa login nem chama um provedor externo.

Falhas de modelo indisponível no plano e programa desatualizado têm mensagens próprias. O `.bat` também mostra o diagnóstico original saneado, limitado a 300 caracteres, apenas em falhas. Essa mensagem não entra na resposta comum da API. `CONFERIR-MOTORES.bat --ia codex` verifica só ChatGPT; `--caprichado` seleciona o segundo esforço. Cada execução gera uma resposta real curta por IA selecionada.

Uso do Codex segue a inicialização e a leitura `account/rateLimits/read` descritas na [documentação oficial do app-server](https://developers.openai.com/codex/app-server/). Toda leitura é descartada após o prazo e o processo é encerrado. No Claude, `/usage` sem limites estruturados resulta em “não informado”.

Uso do Claude (tarefa 04a): `claude -p --input-format stream-json --output-format stream-json` com as mesmas proteções dos pedidos e sem ferramentas. Pelo stdin vão só `initialize` e `get_usage` com `skip_behaviors: true`, sem nenhuma mensagem de usuário; o processo é encerrado ao receber a resposta. `rate_limits.five_hour` e `.seven_day` trazem `utilization` de 0 a 100 (usado) e `resets_at` ISO ou nulo; `rate_limits_available: false` ou valores nulos viram "não informado". O `rate_limit_event` das respostas traz um limite por vez (`rateLimitType`, `utilization` de 0 a 1, `resetsAt` em segundos), conferido no Claude Code 2.1.296. A consulta é experimental e pode mudar com novas versões.

## Acrescentar uma IA pelo arquivo (tarefa 06)

Serve para qualquer serviço ou programa local que aceite o formato da API da OpenAI (`/chat/completions`).

1. Abra `dados/ias.json` (criado na primeira abertura a partir de `exemplos/ias.json`).
2. Acrescente um item com `id` (minúsculo, com hífen), `nome`, `endereco` (terminando em `/v1` ou equivalente), `modelo` e `"ligado": false`.
3. **Modelo no computador** (por exemplo, Ollama): use `http://127.0.0.1:PORTA/v1` e não informe chave. Não cobra nada.
4. **Serviço pago:** o endereço precisa ser `https`. Crie no Windows uma variável de ambiente do usuário com a chave (Configurações → Sistema → Sobre → Configurações avançadas do sistema → Variáveis de Ambiente → Nova) e escreva só o **nome** dela em `variavelChave` (por exemplo, `INTEGREX_CHAVE_SERVICO`). A chave nunca vai para o arquivo.
5. Abra o INTEGREX.IA → Configurações → **Outras IAs**. Clique em **Testar** (a IA local responde à lista de modelos; a paga só tem a configuração conferida, sem chamada) e em **Ligar**. Serviço pago pede para aceitar o custo e um teto de pedidos por dia, contado no próprio computador.
6. Ligada, a IA entra na mesma lista de conectores: aparece nos modos, em Comparar, na revisão e nas regras, sem código novo. O sistema nunca segue redirecionamento com a chave.

## Criar um conector de programa

Para uma IA que roda por um programa de linha de comando (como o Claude Code e o Codex):

1. Crie `src/conectores/nome.mjs` exportando uma função que devolve um objeto com o contrato da tabela acima: `id`, `nome`, `tipo`, `cobranca`, `situacao()`, `responder()` (gerador com eventos `texto`, `final` e `erro`), `uso()` e `usoAtual()`.
2. Rode o programa com `executar()` de `src/processos.mjs`: sem shell, texto por stdin, ambiente de `ambienteSeguro()`, prazo e cancelamento; nunca opções de pular permissão.
3. Acrescente o conector em `src/conectores/lista.mjs`. Nenhuma outra parte do sistema precisa mudar.
4. Escreva os testes com um programa simulado (veja `testes/processos.test.mjs`) e meça o pedido vazio com `npm run medir`: precisa ficar abaixo de 6.000 caracteres.

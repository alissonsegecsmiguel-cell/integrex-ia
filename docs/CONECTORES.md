# Conectores

Cada IA é criada por um arquivo em `src/conectores/` e acrescentada a `lista.mjs`. Servidor, regras, opções de modo e uso leem essa lista. O simulado demonstra uma terceira IA nos testes, sem entrar na lista de produção.

## Contrato

| Campo ou função | Retorno |
|---|---|
| `id`, `nome`, `tipo`, `cobranca` | Identificador estável, nome visível, `plano`, `api` ou `local`, descrição de custo. |
| `situacao()` | `{ pronta, login?, erro? }`; erro contém `codigo` e `mensagem` com uma ação. |
| `responder({ instrucoes, mensagens, modelo, esforco, sinal })` | Iterador assíncrono: `{ tipo: 'texto', texto }`, seguido por `{ tipo: 'final', texto, tokens }` ou `{ tipo: 'erro', erro }`. Nunca enviar raciocínio ou eventos internos. |
| `uso()` | Leitura com prazo de dez segundos, cache de um minuto e sem consulta periódica. |
| `usoAtual()` | Cache imediato; `estado`, `limites`, `lidoEm` e restante quando informado e válido. |

Tokens: `{ entrada, saida, cacheLeitura?, cacheCriacao? }`; `null` significa não informado. Limites: `{ nome, usadoPercentual, janelaMinutos, renovaEm, lidoEm }`. A leitura vencida pede atualização. Formato desconhecido nunca vira estimativa.

Conectores de plano bloqueiam login por API ou ausente. Conectores `api` permanecem desligados nesta versão: uma futura ativação deverá apresentar e exigir aceitação do custo. A lista genérica gera uma opção de modo por conector. Comparação e revisão serão executadas na tarefa 04.

## Processos e economia

`processos.mjs` usa executável nativo ou Node com arquivo JS, nunca shell. Prompts e instruções do agente vão por stdin. Pasta temporária vazia fora do projeto, prazo de cinco minutos, cancelamento por sinal e encerramento da árvore ao receber resultado. O Claude fica sem ferramentas e nega permissões; Codex usa `read-only`, sem shell, pesquisa, aplicativos ou subagentes. As ferramentas internas residuais do Codex não recebem permissão adicional.

`contexto.mjs` seleciona mensagens finais e úteis; limite padrão de seis mensagens e 12.000 caracteres, cortando inteiras da mais antiga. O pedido atual, de até 50.000 caracteres, não é cortado. Instrução base única em `src/instrucao-base.md`. O Claude aceita `--system-prompt-file` na versão instalada; assim o texto base também não aparece nos argumentos.

`codex exec` usa `--ignore-user-config` e não envia `service_tier` nem força prioridade rápida. Economia de tokens vale mais que velocidade; esforço Econômico continua `low`. Login e consulta de uso também não recebem ajuste de prioridade; só reconsiderar no `login status` se comprovadamente indispensável para ler a situação do plano.

`npm run medir` captura somente pedidos locais com credenciais falsas e diretórios de configuração temporários. Não usa login nem chama um provedor externo. Mede o corpo HTTP completo do pedido curto e impõe 6.000 caracteres. Não é necessária atualização dos programas.

Uso do Codex segue a inicialização e a leitura `account/rateLimits/read` descritas na [documentação oficial do app-server](https://developers.openai.com/codex/app-server/). Toda leitura é descartada após o prazo e o processo é encerrado. No Claude, `/usage` sem limites estruturados resulta em “não informado”.

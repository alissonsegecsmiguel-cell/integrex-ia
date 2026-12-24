# HANDOFF: INTEGREX.IA

Memória oficial do projeto. Atualize antes de todo commit. O repositório é público: nada pessoal aqui.

## Em andamento

Tarefa **01 concluída** em 24/12/2026. Próxima tarefa: **02**. Depois executar a 03 e parar para aprovação do catálogo. Tarefas 04 a 07 não autorizadas nesta rodada.

## Concluído

- Base Node.js sem dependências. Git na branch `main`, remoto público e autor local com endereço `noreply`.
- Conferência por `scripts/conferir-motores.mjs` e `CONFERIR-MOTORES.bat`: versões, caminhos reais, opções, login e uma chamada curta por IA, limitada a 90 segundos.
- Processos sem shell, texto por stdin, ambiente sem chaves de API e encerramento da árvore ao receber o resultado, cancelar ou esgotar o prazo.
- Login dos dois programas classificado como **plano**. As chamadas reais foram tentadas, mas nenhuma retornou a resposta curta esperada. O funcionamento real ainda não está aprovado. Registro local em `relatorios/fila/01-relatorio.md`.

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
| 24/12/2026 | Claude recebe instruções por stdin e `--system-prompt` vazio. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Codex recebe `service_tier="fast"` somente nas chamadas do projeto: a versão instalada rejeita `default` da configuração global. Não houve alteração global. **(decidido sem o Alisson, revisar)** |

## Quem pode o quê

Não há login no sistema local. As IAs só respondem, sem criar, alterar ou apagar arquivos. Nunca abrir arquivos de login dos programas.

## Infraestrutura

| Serviço | Situação |
|---|---|
| GitHub | Repositório público `integrex-ia`, inicialmente vazio, ligado como `origin`. |
| Node.js / Git | 24.16.0 / 2.54.0.windows.1. |
| Claude Code / Codex | 2.1.296 / 0.128.0. Login pelo plano confirmado; respostas reais ainda não aprovadas. Não atualizar automaticamente. |
| Hospedagem e banco | Não usa. |

## Pendências

- Aprovar o catálogo ao fim da tarefa 03.
- Confirmar a divisão entre as IAs e decisões marcadas para revisão.
- Diagnosticar as falhas reais sem ultrapassar as chamadas autorizadas pela fila.

## Backlog

- Anexos (PDF, imagem, texto).
- Pesquisa na internet.
- Backup da pasta `dados/`, que não vai para o GitHub.

## Roteiro de teste atual

Conferência manual: dois cliques em `CONFERIR-MOTORES.bat` ou `npm run conferir`. Esse comando faz chamadas reais curtas. Testes simulados entram na tarefa 02.

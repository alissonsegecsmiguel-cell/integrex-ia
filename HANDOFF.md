# HANDOFF: INTEGREX.IA

Memória oficial do projeto. Atualize antes de todo commit. O repositório é público: nada pessoal aqui.

## Em andamento

Tarefas **01 a 03 concluídas** em 24/12/2026. **Parado após a 03**, aguardando aprovação do catálogo. Não iniciar a 04 ou outras tarefas sem novo pedido.

## Concluído

- Base Node.js sem dependências. Git na branch `main`, remoto público e autor local com endereço `noreply`.
- Conferência por `scripts/conferir-motores.mjs` e `CONFERIR-MOTORES.bat`: versões, caminhos reais, opções, login e uma chamada curta por IA, limitada a 90 segundos.
- Processos sem shell, texto por stdin, ambiente sem chaves de API e encerramento da árvore ao receber o resultado, cancelar ou esgotar o prazo.
- Na conferência da tarefa 01, login dos dois programas classificado como **plano**; as chamadas não retornaram a resposta curta esperada. O resultado posterior está nos itens da tarefa 02. Registro local em `relatorios/fila/01-relatorio.md`.
- Tarefa 02: servidor em `127.0.0.1:5190`, proteção de Host, Origin e sessão, resposta por NDJSON, cancelamento e rotas de dados. Persistência atômica sem sobrescrever exemplos já copiados.
- Contrato de conectores, regras locais, contexto limitado, modelos e esforço configuráveis. A terceira IA simulada aparece em regras, modos e uso apenas por entrar na lista de teste.
- `npm test`: 33 testes passaram, incluindo texto de 50 mil caracteres, UTF-8 dividido, erros, bloqueio de login, cancelamento da árvore, prazo, contexto, dados, portas e captura local. A captura mede 2.229 caracteres no Claude e 4.105 no Codex, sem chamada externa nem uso de login.
- Repouso medido com conectores simulados: 45,9 MB de memória e 0 ms de CPU no intervalo de um segundo. Sem temporizador repetido ou dependências.
- Chamada real da 02: Claude respondeu corretamente e informou tokens. ChatGPT não retornou resposta, sem tokens; o app-server entregou os dois limites do plano. `/usage` do Claude não entregou limites estruturados. Valores reais ficam somente no relatório local da 02. Nenhum PID rastreado sobrou.
- ChatGPT ainda precisa de validação real após a retirada de um parâmetro desnecessário de prioridade. A chamada não foi repetida para respeitar o limite da tarefa. `CONFERIR-MOTORES.bat` usa os conectores atuais para uma verificação manual.
- Tarefa 03: tokens `--ix-`, componentes reutilizáveis, documentação e catálogo HTML independente em `docs/catalogo/design-system__integrex-ia.html`. Abre com dois cliques, sem servidor ou recursos externos; temas claro e escuro e cinco modos com conversas fictícias.
- Validação final: **35 testes passaram**. Catálogo de aproximadamente 78 KB. Navegador conferiu **40 cenários** (dois temas, quatro larguras e cinco modos), texto longo e código largo sem transbordamento, contraste mínimo observado de **4,98:1**, 68 controles por Tab, foco visível e interações. Sem erros de JavaScript ou pedidos externos. 24 prints e resultados detalhados somente em `relatorios/fila/`.
- A limpeza de uma pasta temporária do primeiro teste visual foi bloqueada pela revisão automática. Ficou fora do projeto, sem login ou dados pessoais. Os navegadores de teste foram encerrados; o diagnóstico passou a aguardar o fechamento antes da limpeza normal.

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
| 24/12/2026 | Claude usa `--system-prompt-file` para a instrução base estática; instruções do agente e pedidos continuam por stdin. `--tools` vazio, `--restricted` e `dontAsk` retiram ferramentas e negam permissões. O prompt vazio da 01 foi substituído após a captura mostrar o envio das instruções padrão. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Codex recebe `service_tier="fast"` apenas no diagnóstico de login e app-server, pois a versão instalada rejeita `default` global. O envio ignora a configuração global e não força prioridade. Nenhuma configuração global foi alterada. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Rotas de envio da 02 executam uma IA; comparação e revisão ficam para a tarefa 04, conforme o limite desta rodada. **(decidido sem o Alisson, revisar)** |
| 24/12/2026 | Proposta visual em tons frios discretos, ação azul e seis cores de IA sem relação com marcas; fonte do sistema. HTML do catálogo incorpora os estilos de referência para funcionar sozinho, com teste de consistência. QA usa navegador instalado e perfil temporário, sem bibliotecas. **(decidido sem o Alisson, revisar)** |

## Quem pode o quê

Não há login no sistema local. As IAs só respondem, sem criar, alterar ou apagar arquivos. Nunca abrir arquivos de login dos programas.

## Infraestrutura

| Serviço | Situação |
|---|---|
| GitHub | Repositório público `integrex-ia`, inicialmente vazio, ligado como `origin`. |
| Node.js / Git | 24.16.0 / 2.54.0.windows.1. |
| Claude Code / Codex | 2.1.296 / 0.128.0. Login pelo plano confirmado; resposta do Claude aprovada na 02. ChatGPT ainda não aprovado na chamada real. Não atualizar automaticamente. |
| Hospedagem e banco | Não usa. |

## Pendências

- Aprovar ou ajustar o catálogo: abrir `docs/catalogo/design-system__integrex-ia.html` com dois cliques. A interface real da tarefa 04 depende dessa aprovação.
- Confirmar a divisão entre as IAs e decisões marcadas para revisão.
- Validar a resposta real do ChatGPT pelo `.bat`, sem alterar login nem atualizar o programa automaticamente.

## Backlog

- Anexos (PDF, imagem, texto).
- Pesquisa na internet.
- Backup da pasta `dados/`, que não vai para o GitHub.

## Roteiro de teste atual

`npm test` usa conectores simulados, captura HTTP local com credenciais falsas e verificações do design system. `npm run medir` repete somente a captura local. `npm run verificar:catalogo` verifica o catálogo no navegador instalado e salva prints fora do Git. `npm start` inicia o servidor, ainda sem a interface da tarefa 04; `Ctrl+C` encerra o servidor e seus processos. O catálogo é aberto como arquivo, nunca por rota.

Conferência manual: dois cliques em `CONFERIR-MOTORES.bat` ou `npm run conferir`. Esse comando faz chamadas reais curtas.

# INTEGREX.IA

Chat local para Windows que reúne o Claude Code e o Codex em uma janela só e escolhe qual dos dois responde cada pedido.

- Usa os programas `claude` e `codex` já instalados e logados no seu plano. Não usa chave de API.
- Roda só no seu computador (`127.0.0.1`). As perguntas vão para a Anthropic e a OpenAI, como nos programas oficiais.
- Mostra quanto resta do limite de cada plano, quando o programa informa.
- Node.js puro, sem dependências externas.

Projeto pessoal e independente, sem ligação com a Anthropic ou a OpenAI. Cada pessoa usa a própria conta e segue os termos de cada serviço.

**Situação:** em construção. O estado atual está no [`HANDOFF.md`](HANDOFF.md) e o que o sistema faz está em [`docs/PRODUTO.md`](docs/PRODUTO.md).

Requer Node.js 22 ou mais recente. Não precisa de `npm install`.

Para ChatGPT, requer Codex 0.180.0 ou mais recente, atualizado manualmente. Usa `gpt-6-luna` no Econômico e `gpt-6.2-sol` no Caprichado, com modelos configuráveis e catálogo local reduzido.

Para conferir a instalação e o login dos programas, abra `CONFERIR-MOTORES.bat` ou execute `node scripts/conferir-motores.mjs`. A conferência faz uma chamada real curta por IA, somente quando o login é pelo plano. O diagnóstico mostra os caminhos locais; não publique sua saída sem revisá-la.

Use `CONFERIR-MOTORES.bat --ia codex` para conferir só ChatGPT ou acrescente `--caprichado` para testar o segundo modelo. Falhas mostram orientação e a mensagem original limitada e saneada.

`npm test` executa testes simulados e captura de envio em servidor local com credenciais falsas. `npm run medir` repete apenas essa captura, sem chamar um provedor externo.

`npm start` inicia o servidor em `http://127.0.0.1:5190`. A interface será montada após aprovação do catálogo. Encerre com `Ctrl+C`. Dados e configurações ficam em `dados/`, fora do Git. O contrato de integração está em [`docs/CONECTORES.md`](docs/CONECTORES.md).

Para avaliar o visual minimalista, dê dois cliques em [`docs/catalogo/design-system__integrex-ia.html`](docs/catalogo/design-system__integrex-ia.html). Ele abre direto na demonstração dos cinco modos, sem servidor, internet ou chamadas às IAs. No ícone de configurações, troque o tema ou abra o catálogo de componentes com índice numerado. Os padrões estão em [`docs/DESIGN-SYSTEM.md`](docs/DESIGN-SYSTEM.md).

`npm run verificar:catalogo` confere o visual com Edge ou Chrome instalado e perfil temporário sem login. Salva prints privados em `relatorios/fila/prints/03a/`; com o protótipo local em `referencias/visual-2026-12-24/`, também monta as comparações lado a lado. Essas pastas não vão para o Git.

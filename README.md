# INTEGREX.IA

Chat local para Windows que reúne o Claude Code e o Codex numa janela só e escolhe qual dos dois responde cada pedido.

- Usa os programas `claude` e `codex` já instalados e logados no seu plano. Não usa chave de API.
- Roda só no seu computador (`127.0.0.1`). As perguntas vão para a Anthropic e a OpenAI, como nos programas oficiais.
- Mostra quanto resta do limite de cada plano, quando o programa informa.
- Node.js puro, sem dependências externas e sem `npm install`.

Projeto pessoal e independente, sem ligação com a Anthropic ou a OpenAI. Cada pessoa usa a própria conta e segue os termos de cada serviço. O estado atual está no [`HANDOFF.md`](HANDOFF.md) e o que o sistema faz, em [`docs/PRODUTO.md`](docs/PRODUTO.md).

## Instalar

1. Instale o [Node.js](https://nodejs.org/) 22 ou mais recente.
2. Instale e faça login nos programas oficiais: Claude Code (`claude`) e, para o ChatGPT, Codex 0.180.0 ou mais recente (`codex`). O login precisa ser pelo plano, não por chave de API.
3. Baixe esta pasta. Para conferir a instalação, dê dois cliques em `CONFERIR-MOTORES.bat`. Ele faz uma chamada real curta por IA.
4. Dê dois cliques em `CRIAR-ATALHO.bat`. Ele cria o ícone **INTEGREX.IA** na área de trabalho e os nomes `integrex` e `ia` no Win + R, só para o seu usuário e sem pedir administrador. Se mudar a pasta de lugar, rode de novo. `REMOVER-ATALHO.bat` desfaz só o que ele criou.

## Abrir e fechar

- Dois cliques no ícone **INTEGREX.IA**, ou Win + R e digite `ia` (ou `integrex`). Também funciona `ABRIR-INTEGREX.bat`.
- Abre numa janela própria do Edge. Sem Edge, abre no navegador padrão. Se já estiver aberto, traz a janela em vez de abrir outro sistema.
- Para fechar, feche a janela. O sistema encerra sozinho 2 minutos depois, nunca no meio de uma resposta.
- Se o computador dormir, a janela reconecta ao voltar ou explica como reabrir.

## Usar

- Escreva e aperte Enter (Shift + Enter quebra a linha). O modo **Automático** escolhe a IA pelas regras; o símbolo ao lado da resposta diz quem respondeu e por quê.
- Outros modos: só Claude, só ChatGPT, **Os dois** (lado a lado, com "Preferi esta") e **Um faz, o outro revisa**.
- Cada resposta pode ser copiada, salva em `dados/salvos/` ou refeita com a outra IA.
- Os anéis no canto esquerdo mostram quanto resta de cada plano; um clique abre o painel com todas as IAs. Abaixo de 20%, uma linha curta perto do campo avisa e oferece trocar de IA. No Automático, se as regras escolherem uma IA sem limite, o sistema pergunta antes de enviar; nunca troca sozinho.

## Botão laranja dentro do campo

Se aparecer um botão laranja no canto do campo de mensagem, ele não é do INTEGREX.IA: vem da extensão **LanguageTool**, instalada no Edge, que entra em todos os campos de texto. A janela própria usa o mesmo perfil do Edge, então as extensões aparecem nela também. Para desligar só aqui:

1. No Edge, abra `edge://extensions`.
2. Em LanguageTool, clique em **Detalhes**.
3. Em **Acesso ao site**, escolha **Em sites específicos** e deixe `http://127.0.0.1:5190` fora da lista. Outra opção é desligar a extensão inteira pelo botão ao lado do nome.

O sistema nunca muda configurações do navegador.

## Criar um agente

Crie um arquivo `.md` em `dados/agentes/`, no formato do exemplo [`exemplos/agentes/copywriter.md`](exemplos/agentes/copywriter.md):

```
Nome: Escrita clara
Descrição: Ajuda a escrever e revisar textos curtos.
IA: claude

Instruções do agente, em texto livre.
```

Ele aparece no seletor de agente ao lado do campo. No Automático, a IA do agente responde; nos outros modos, vale o modo escolhido e o agente entra só com as instruções.

## Mudar as regras

As regras do Automático ficam em `dados/regras.json`, criado na primeira abertura a partir de [`exemplos/regras.json`](exemplos/regras.json). Cada regra tem nome, IA, palavras e peso; vence a maior soma. Sem regra vencedora, a conversa continua com a última IA que respondeu. A escolha é local, sem chamar uma IA para decidir.

## Onde ficam os dados

Tudo fica em `dados/`, que nunca vai para o Git: conversas (`dados/conversas/`), agentes, regras, configurações, preferências e respostas salvas. Faça cópia dessa pasta se quiser backup. Configurações (mensagens enviadas, tempo limite, modelo de cada IA e tema) também podem ser mudadas no ícone de ajustes.

## Usar a partir de outro programa (MCP)

Claude Code, Codex e outros programas com MCP podem mandar pedidos ao INTEGREX.IA, só neste computador:

1. No INTEGREX.IA, abra Configurações → **Agentes de fora**, clique em **Ligar a entrada** e em **Criar agente**. A senha aparece uma vez: copie.
2. No Claude Code: `claude mcp add integrex --env INTEGREX_SENHA=<senha> -- node "C:\caminho\do\integrex-ia\scripts\mcp-integrex.mjs"`. Em outro programa, configure um servidor MCP por stdio com o comando `node`, o caminho de `scripts/mcp-integrex.mjs` e a variável `INTEGREX_SENHA`.
3. O programa ganha a ferramenta `perguntar_integrex`. Também dá para chamar direto: `POST http://127.0.0.1:5190/api/v1/perguntar` com `Authorization: Bearer <senha>` e `{ "pedido": "...", "modo": "automatico" }`.

Limites: 20 pedidos por dia por agente (muda ao criar), um pedido por vez, só modos de uma chamada e pausa quando o uso restante fica abaixo de 20% ou não pode ser lido. Uso pessoal: antes de deixar outra pessoa ou um serviço público usar seus planos por aqui, confira os termos da Anthropic e da OpenAI.

## Para desenvolver

- `npm test`: testes com IAs simuladas e captura de envio local com credenciais falsas.
- `npm run verificar:app`, `npm run verificar:uso` e `npm run verificar:catalogo`: conferem a tela no Edge ou Chrome instalado, com perfil temporário, e salvam prints em `relatorios/`, fora do Git.
- `npm start`: inicia o servidor em `http://127.0.0.1:5190` sem fechar sozinho; encerre com `Ctrl+C`.
- O visual segue o design system: abra [`docs/catalogo/design-system__integrex-ia.html`](docs/catalogo/design-system__integrex-ia.html) com dois cliques. Padrões em [`docs/DESIGN-SYSTEM.md`](docs/DESIGN-SYSTEM.md). Contrato das IAs em [`docs/CONECTORES.md`](docs/CONECTORES.md).
- `node scripts/gerar-icone.mjs` refaz o ícone `publico/integrex.ico`.

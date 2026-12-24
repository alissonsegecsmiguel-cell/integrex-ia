# Design system — INTEGREX.IA

Uma ferramenta calma, com o texto em primeiro lugar. Nome em fonte do sistema, sem símbolo ou logo. Abra `catalogo/design-system__integrex-ia.html` com dois cliques: o catálogo é independente do servidor, contém exemplos fictícios e ainda precisa de aprovação.

## Tokens

`publico/design-system/tokens.css` é a referência. Use somente variáveis `--ix-`: fundo, superfície, texto, texto secundário, linhas, ação, foco, erro, aviso e sucesso; fontes locais; escala tipográfica; espaços de 4 a 96 px; raios de 6 a 16 px; sombras e movimento curto. `data-tema="claro"` e `data-tema="escuro"` escolhem o tema; sem atributo, segue o sistema.

Há seis cores de IA, `--ix-ia-1` a `--ix-ia-6`, atribuídas pela posição na lista de conectores, com o nome sempre ao lado. Nos exemplos, Claude usa ameixa e ChatGPT azul acinzentado. Não usar cores, símbolos ou logos das marcas. Cor nunca substitui texto.

## Componentes

Todos estão em `publico/design-system/componentes.css`, com exemplos no catálogo antes do uso na interface.

| Componente | Quando usar |
|---|---|
| Botões e foco | Ação principal preenchida, secundária com borda e discreta para apoio. Alvo mínimo de 44 px. Indisponibilidade explica o motivo ao clicar. |
| Campo e editor | Rótulo visível, mensagem multilinha, seleção nativa de modo, agente e esforço. Sem histórico é um botão de alternância com estado anunciado. |
| Contador e espera | Quantidade de chamadas antes do envio; espera e cancelamento no mesmo contexto. Sem animação contínua. |
| Mensagem e resposta | Pedido à direita, resposta com largura confortável e metadados de quem respondeu e por quê. Código em bloco rolável pelo teclado. |
| Comparação e revisão | Colunas que viram uma no celular, preferência explícita, etapas em `details`; versão final visível. |
| Aviso, erro e retorno | Texto diz o que ocorreu e o que fazer; `role="alert"` para erro, região de estado para retorno. Nada depende apenas de cor. |
| Conversas e vazio | Títulos reconhecíveis, seleção visível, botão para começar. Estado vazio orienta a primeira ação. |
| Uso de plano | Nome, percentual livre quando informado, hora da leitura e renovação; detalhe em `details`. Abaixo de 20% avisa, esgotado orienta esperar, desconhecido diz “não informado”, vencido pede atualização. |
| Estrutura do chat | Lateral, cabeçalho, conversa e editor. No celular a lateral passa para cima; o texto e os controles continuam acessíveis. |
| Estrutura do catálogo | Cabeçalho com tema e atalhos, índice numerado e grupos. Último grupo contém as cinco telas completas. |

## Acessibilidade e limites

Contraste mínimo de 4,5:1 para texto e 3:1 para controles/foco nos dois temas. Foco de 3 px com afastamento; rótulos, títulos, seletores nativos, botões reais e etapas operáveis pelo teclado. Tab percorre controles; Enter ou Espaço aciona; setas trocam abas dos modos. Código largo rola dentro do bloco, sem alargar a página. Texto longo quebra sem esconder conteúdo.

Respeitar `prefers-reduced-motion`. Não carregar fontes, bibliotecas, imagens ou outros recursos da internet. Não usar `innerHTML` para respostas. O catálogo usa apenas HTML, CSS e JavaScript próprios, embutidos no arquivo; os dois blocos de CSS precisam permanecer iguais aos arquivos de referência. Não há build nem instalação.

Evitar animação decorativa, cores diferentes por botão sem motivo, parágrafos longos em cartões estreitos, texto miúdo com baixo contraste e informações de implementação no fluxo de conversa. Nenhum botão do catálogo chama uma IA: os retornos identificam a demonstração.

Validação: `npm test` confere as combinações de cores e a independência do HTML. `npm run verificar:catalogo` usa o Edge ou Chrome já instalado, em perfil temporário sem login, com pedidos externos bloqueados. Confere quarenta cenários (dois temas, quatro larguras e cinco modos), contraste do texto renderizado, teclado e interações, e salva prints em `relatorios/fila/prints/`. Esse comando é de verificação, não é uma etapa para abrir ou usar o catálogo.

# Arquivos de conversa

Cada conversa ocupa um JSON em `dados/conversas/`, fora do Git. Abrir o sistema ou selecionar “Nova conversa” não cria arquivo: ele nasce no envio da primeira mensagem, antes de chamar a IA. Erro ou cancelamento conserva o pedido; pedaços de texto não são gravados como resposta final. A cada resposta final, o mesmo arquivo é atualizado atomicamente antes de a tela receber o evento final.

O nome começa com a data em São Paulo (`AAAA-MM-DD`) e até 40 caracteres do início do pedido, sem acentos e com separadores em hífen. Nomes repetidos recebem `--2`, `--3` etc. A criação exclusiva impede sobrescrever outro arquivo, inclusive em criações simultâneas. A atualização nunca muda o nome da conversa.

## Rotas para a interface

Todas exigem código de sessão; envio e alteração exigem também Origin local.

| Rota | Comportamento |
|---|---|
| `GET /api/conversas` | Retorna somente `id`, título resumido derivado do nome e data da última alteração. Usa os nomes e metadados do diretório; não abre os JSONs. |
| `GET /api/conversas/:id` | Carrega o conteúdo só da conversa selecionada. |
| `POST /api/enviar` | Sem `conversaId`, cria a conversa ao enviar. Com `conversaId`, lê apenas esse arquivo e usa seu histórico salvo. O evento `inicio` retorna `id` do pedido para cancelamento e `conversaId` para os próximos envios. |
| `PUT /api/conversas/:id` | Atualiza somente uma conversa que já existe; não cria um rascunho vazio. O título da lista continua derivado do nome inicial do arquivo. |
| `DELETE /api/conversas/:id` | Exige JSON `{ "confirmado": true }` e apaga apenas esse arquivo. Recusa mudança enquanto a conversa recebe resposta. |

A tarefa 04 deve pedir confirmação na tela antes de chamar a exclusão. Cancelar a confirmação não envia o pedido. Não é permitido apagar diretórios, outras conversas ou configurações. O nome recebido na rota sempre passa pela validação de identificador, sem conversão direta de texto livre em caminho.

Não há índice adicional, banco ou leitura periódica. As conversas completas ficam somente em seus próprios arquivos; a lista pode ser refeita a partir do diretório, mesmo se um JSON estiver incompleto.

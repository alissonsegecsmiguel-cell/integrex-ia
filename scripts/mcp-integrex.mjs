// Servidor MCP por stdio, sem biblioteca (tarefa 07): ferramenta "perguntar_integrex", que chama a entrada local do INTEGREX.IA.
// Configure no Claude Code, no Codex ou em outro programa com MCP, passando INTEGREX_SENHA (a senha do agente) no ambiente.
import { createInterface } from 'node:readline';

const endereco = process.env.INTEGREX_ENDERECO ?? 'http://127.0.0.1:5190';
const versoes = ['2025-06-18', '2025-03-26', '2024-11-05'];
const ferramenta = {
  name: 'perguntar_integrex',
  description: 'Envia um pedido ao INTEGREX.IA, que escolhe entre Claude e ChatGPT pelas regras locais e devolve a resposta, a IA usada e os tokens.',
  inputSchema: { type: 'object', properties: { pedido: { type: 'string', description: 'O pedido, em texto.' }, modo: { type: 'string', description: 'Opcional: "automatico" (padrão) ou "ia:claude", "ia:codex".' }, agente: { type: 'string', description: 'Opcional: identificador de um agente do INTEGREX.IA.' } }, required: ['pedido'] }
};

const responder = (id, resultado) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result: resultado }) + '\n');
const falhar = (id, codigo, mensagem) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: codigo, message: mensagem } }) + '\n');

async function perguntar(argumentos) {
  // Sem volta infinita: dentro de um processo aberto pelo INTEGREX.IA, o pedido não volta para ele.
  if (process.env.INTEGREX_ORIGEM) return { isError: true, content: [{ type: 'text', text: 'Recusado: este pedido nasceu dentro do INTEGREX.IA e voltaria para ele.' }] };
  if (!process.env.INTEGREX_SENHA) return { isError: true, content: [{ type: 'text', text: 'Falta a variável INTEGREX_SENHA com a senha do agente (criada no INTEGREX.IA, em Configurações → Agentes de fora).' }] };
  try {
    const resposta = await fetch(endereco + '/api/v1/perguntar', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.INTEGREX_SENHA }, body: JSON.stringify({ pedido: argumentos?.pedido, modo: argumentos?.modo, agente: argumentos?.agente }), signal: AbortSignal.timeout(320_000) });
    const valor = await resposta.json().catch(() => ({}));
    if (!resposta.ok) return { isError: true, content: [{ type: 'text', text: valor.erro ?? 'O INTEGREX.IA recusou o pedido (' + resposta.status + ').' }] };
    return { content: [{ type: 'text', text: valor.resposta }], structuredContent: { resposta: valor.resposta, ia: valor.ia, regra: valor.regra, tokens: valor.tokens } };
  } catch { return { isError: true, content: [{ type: 'text', text: 'O INTEGREX.IA não está aberto neste computador. Abra pelo ícone ou pelo Win + R e tente de novo.' }] }; }
}

createInterface({ input: process.stdin }).on('line', async linha => {
  let mensagem;
  try { mensagem = JSON.parse(linha); } catch { return falhar(null, -32700, 'JSON inválido.'); }
  const { id, method, params } = mensagem;
  if (method === 'initialize') return responder(id, { protocolVersion: versoes.includes(params?.protocolVersion) ? params.protocolVersion : versoes[0], capabilities: { tools: {} }, serverInfo: { name: 'integrex-ia', version: '1.0.0' } });
  if (method === 'notifications/initialized' || id === undefined) return;
  if (method === 'ping') return responder(id, {});
  if (method === 'tools/list') return responder(id, { tools: [ferramenta] });
  if (method === 'tools/call') {
    if (params?.name !== ferramenta.name) return falhar(id, -32602, 'Ferramenta desconhecida.');
    return responder(id, await perguntar(params.arguments));
  }
  falhar(id, -32601, 'Método não suportado.');
});

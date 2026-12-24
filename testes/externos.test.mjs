import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';

async function preparar(acao) {
  return comPastaVazia(async raiz => {
    const pastaDados = join(raiz, 'dados');
    const chamadas = [];
    const usos = { claude: 60, codex: 60 };
    const conectores = ['claude', 'codex'].map(id => {
      const conector = criarSimulado({ id, nome: id === 'claude' ? 'Claude' : 'ChatGPT', texto: 'Resposta de ' + id });
      const responder = conector.responder;
      conector.responder = async function* (entrada) { chamadas.push(id); if (usos.lento) await new Promise(concluir => setTimeout(concluir, 600)); yield* responder.call(this, entrada); };
      conector.usoAtual = () => ({ restantePercentual: usos[id] });
      conector.tipo = 'plano';
      return conector;
    });
    const sistema = await criarServidor({ porta: 0, pastaDados, conectores });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const tela = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, corpo) => { const r = await fetch(sistema.endereco + '/api/' + rota, { method: corpo ? 'POST' : 'GET', headers: tela, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }); return { status: r.status, corpo: await r.json() }; };
      const perguntar = async (corpo, cabecalhos = {}) => { const r = await fetch(sistema.endereco + '/api/v1/perguntar', { method: 'POST', headers: { 'content-type': 'application/json', ...cabecalhos }, body: JSON.stringify(corpo) }); return { status: r.status, corpo: await r.json() }; };
      await acao({ req, perguntar, chamadas, usos, pastaDados, endereco: sistema.endereco });
    } finally { await sistema.fechar(); }
  });
}

test('Recusas sem chamar IA: desligado, sem senha, senha errada, navegador, volta infinita, modo de várias chamadas, uso ilegível ou baixo, limite diário', () => preparar(async ({ req, perguntar, chamadas, usos, pastaDados }) => {
  assert.equal((await perguntar({ pedido: 'Oi' })).status, 403, 'Desligado por padrão.');
  await req('externos/ligar', { ligado: true });
  const criado = await req('externos/agente', { nome: 'Agente de teste', limiteDiario: 2 });
  const senha = criado.corpo.senha;
  assert.match(senha, /^ix_/);
  assert.doesNotMatch(JSON.stringify(await req('externos')), /ix_|scrypt/, 'A senha aparece uma vez só.');
  assert.doesNotMatch(await readFile(join(pastaDados, 'externos.json'), 'utf8'), new RegExp(senha), 'Guardada só como hash.');
  const autorizado = { authorization: 'Bearer ' + senha };
  const casos = [
    [{ pedido: 'Oi' }, {}, 401], [{ pedido: 'Oi' }, { authorization: 'Bearer ix_errada' }, 401],
    [{ pedido: 'Oi' }, { ...autorizado, origin: 'https://site.invalid' }, 403], [{ pedido: 'Oi' }, { ...autorizado, 'sec-fetch-site': 'cross-site' }, 403],
    [{ pedido: 'Oi' }, { ...autorizado, 'x-integrex-origem': '1' }, 508], [{ pedido: 'Oi', modo: 'comparar' }, autorizado, 400], [{ pedido: 'Oi', modo: 'revisar' }, autorizado, 400]
  ];
  for (const [corpo, cabecalhos, status] of casos) assert.equal((await perguntar(corpo, cabecalhos)).status, status, JSON.stringify(cabecalhos));
  usos.claude = null;
  assert.match((await perguntar({ pedido: 'Escreva a copy', modo: 'ia:claude' }, autorizado)).corpo.erro, /não pôde ser lido/);
  usos.claude = 15;
  assert.match((await perguntar({ pedido: 'Escreva a copy', modo: 'ia:claude' }, autorizado)).corpo.erro, /menos de 20%/);
  assert.equal(chamadas.length, 0, 'Nenhuma IA chamada nas recusas.');
  usos.claude = 60;
  for (let vez = 0; vez < 2; vez++) assert.equal((await perguntar({ pedido: 'Escreva a copy', modo: 'ia:claude' }, autorizado)).status, 200);
  const acima = await perguntar({ pedido: 'Oi', modo: 'ia:claude' }, autorizado);
  assert.equal(acima.status, 429); assert.match(acima.corpo.erro, /Limite de 2 pedidos/);
  assert.equal(chamadas.length, 2);
}));

test('Pedido aceito devolve resposta, IA, regra e tokens; registro na tela; um por vez, com a tela funcionando; desligar tudo', () => preparar(async ({ req, perguntar, usos }) => {
  await req('externos/ligar', { ligado: true });
  const senha = (await req('externos/agente', { nome: 'Codex de fora' })).corpo.senha;
  const autorizado = { authorization: 'Bearer ' + senha };
  const resposta = await perguntar({ pedido: 'Corrija o CSS desta página' }, autorizado);
  assert.equal(resposta.status, 200);
  assert.deepEqual(Object.keys(resposta.corpo).sort(), ['ia', 'regra', 'resposta', 'tokens']);
  assert.equal(resposta.corpo.ia, 'ChatGPT'); assert.equal(resposta.corpo.resposta, 'Resposta de codex');
  const estado = await req('externos');
  assert.equal(estado.corpo.registro[0].agente, 'Codex de fora'); assert.equal(estado.corpo.registro[0].ia, 'ChatGPT');
  assert.equal(estado.corpo.agentes[0].limiteDiario, 20); assert.equal(estado.corpo.agentes[0].usadosHoje, 1);
  usos.lento = true;
  const primeiro = perguntar({ pedido: 'Oi', modo: 'ia:claude' }, autorizado);
  await new Promise(concluir => setTimeout(concluir, 150));
  assert.equal((await perguntar({ pedido: 'Oi', modo: 'ia:claude' }, autorizado)).status, 409);
  assert.equal((await req('catalogo')).status, 200, 'A tela continua funcionando.');
  assert.equal((await primeiro).status, 200);
  await req('externos/ligar', { ligado: false });
  assert.equal((await perguntar({ pedido: 'Oi' }, autorizado)).status, 403);
}));

test('MCP por stdio: ferramenta perguntar_integrex chama a entrada local; dentro do INTEGREX.IA, recusa a volta', () => preparar(async ({ req, endereco }) => {
  await req('externos/ligar', { ligado: true });
  const senha = (await req('externos/agente', { nome: 'MCP' })).corpo.senha;
  const conversar = async ambienteExtra => {
    const { INTEGREX_ORIGEM, ...limpo } = process.env;
    const filho = spawn(process.execPath, [fileURLToPath(new URL('../scripts/mcp-integrex.mjs', import.meta.url))], { env: { ...limpo, INTEGREX_ENDERECO: endereco, INTEGREX_SENHA: senha, ...ambienteExtra }, stdio: ['pipe', 'pipe', 'inherit'] });
    const respostas = []; let buffer = '';
    filho.stdout.on('data', pedaco => { buffer += pedaco; let fim; while ((fim = buffer.indexOf('\n')) >= 0) { respostas.push(JSON.parse(buffer.slice(0, fim))); buffer = buffer.slice(fim + 1); } });
    const esperar = async quantidade => { for (let i = 0; i < 100 && respostas.length < quantidade; i++) await new Promise(concluir => setTimeout(concluir, 50)); };
    for (const mensagem of [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'teste', version: '1' } } }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 2, method: 'tools/list' }, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'perguntar_integrex', arguments: { pedido: 'Escreva a copy da página', modo: 'ia:claude' } } }]) filho.stdin.write(JSON.stringify(mensagem) + '\n');
    await esperar(3);
    filho.kill();
    return respostas;
  };
  const respostas = await conversar({});
  assert.equal(respostas[0].result.serverInfo.name, 'integrex-ia');
  assert.equal(respostas[1].result.tools[0].name, 'perguntar_integrex');
  assert.equal(respostas[2].result.content[0].text, 'Resposta de claude');
  assert.equal(respostas[2].result.structuredContent.ia, 'Claude');
  const dentro = await conversar({ INTEGREX_ORIGEM: '1' });
  assert.equal(dentro[2].result.isError, true); assert.match(dentro[2].result.content[0].text, /nasceu dentro do INTEGREX/);
}));

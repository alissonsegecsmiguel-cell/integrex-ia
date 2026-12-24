import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { validarIa } from '../src/conectores/api-compativel.mjs';

test('Endereço de fora só com https; sem usuário ou senha no endereço; modelo local sem chave', () => {
  assert.throws(() => validarIa({ id: 'x', nome: 'X', endereco: 'http://api.exemplo.com/v1', modelo: 'm', variavelChave: 'CHAVE_X' }), /https/);
  assert.throws(() => validarIa({ id: 'x', nome: 'X', endereco: 'https://u:s@api.exemplo.com/v1', modelo: 'm', variavelChave: 'CHAVE_X' }), /usuário ou senha/);
  assert.throws(() => validarIa({ id: 'x', nome: 'X', endereco: 'https://api.exemplo.com/v1', modelo: 'm' }), /variável de ambiente/);
  assert.throws(() => validarIa({ id: 'claude', nome: 'X', endereco: 'http://127.0.0.1:1/v1', modelo: 'm' }), /já é usado/);
  assert.equal(validarIa({ id: 'local', nome: 'Local', endereco: 'http://127.0.0.1:11434/v1', modelo: 'm' }).local, true);
});

async function servidorCompativel() {
  const pedidos = [];
  const servidor = createServer(async (pedido, resposta) => {
    let corpo = ''; for await (const pedaco of pedido) corpo += pedaco;
    pedidos.push({ url: pedido.url, corpo: corpo ? JSON.parse(corpo) : null, autorizacao: pedido.headers.authorization ?? null });
    if (pedido.url.endsWith('/models')) { resposta.writeHead(200, { 'content-type': 'application/json' }); return resposta.end('{"data":[]}'); }
    resposta.writeHead(200, { 'content-type': 'application/json' });
    resposta.end(JSON.stringify({ choices: [{ message: { content: 'Resposta da IA local.' } }], usage: { prompt_tokens: 12, completion_tokens: 4 } }));
  });
  await new Promise(concluir => servidor.listen(0, '127.0.0.1', concluir));
  return { pedidos, endereco: `http://127.0.0.1:${servidor.address().port}/v1`, fechar: () => new Promise(concluir => servidor.close(concluir)) };
}

async function preparar(acao, { ias = null, buscarIa } = {}) {
  return comPastaVazia(async raiz => {
    const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
    if (ias) await writeFile(join(pastaDados, 'ias.json'), JSON.stringify(ias));
    const conectores = [criarSimulado({ id: 'claude', nome: 'Claude' }), criarSimulado({ id: 'codex', nome: 'ChatGPT' })];
    const sistema = await criarServidor({ porta: 0, pastaDados, conectores, ...(buscarIa ? { buscarIa } : {}) });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, corpo) => { const r = await fetch(sistema.endereco + '/api/' + rota, { method: corpo ? 'POST' : 'GET', headers, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }); const texto = await r.text(); let valor; try { valor = JSON.parse(texto); } catch { valor = texto.trim().split('\n').map(JSON.parse); } return { status: r.status, corpo: valor }; };
      await acao({ req, conectores });
    } finally { await sistema.fechar(); }
  });
}

test('Com tudo desligado, o sistema fica igual: só as duas IAs, sem pedido para fora', () => preparar(async ({ req }) => {
  const catalogo = await req('catalogo');
  assert.deepEqual(catalogo.corpo.conectores.map(item => item.id), ['claude', 'codex']);
  assert.ok(catalogo.corpo.modos.some(modo => modo.nome === 'Os dois'));
  assert.deepEqual((await req('ias')).corpo.map(item => [item.id, item.ligado]), [['modelo-local', false], ['servico-pago', false]]);
}));

test('IA simulada entra só pela edição de dados/ias.json e funciona no modo dela, em Comparar e na revisão', async () => {
  const local = await servidorCompativel();
  try {
    await preparar(async ({ req }) => {
      const catalogo = await req('catalogo');
      assert.deepEqual(catalogo.corpo.conectores.map(item => item.id), ['claude', 'codex', 'local-teste']);
      assert.ok(catalogo.corpo.modos.some(modo => modo.id === 'ia:local-teste'));
      assert.ok(catalogo.corpo.modos.some(modo => modo.nome === 'Comparar'), 'Com três IAs, "Os dois" vira "Comparar".');
      const sozinha = await req('enviar', { pedido: 'Olá', modo: 'ia:local-teste' });
      assert.equal(sozinha.corpo.find(evento => evento.tipo === 'final').texto, 'Resposta da IA local.');
      const comparar = await req('enviar', { pedido: 'Compare', modo: 'comparar', participantes: ['claude', 'local-teste'] });
      assert.equal(comparar.corpo.filter(evento => evento.tipo === 'final').length, 2);
      const revisar = await req('enviar', { pedido: 'Revise', modo: 'revisar', participantes: ['local-teste', 'codex'] });
      assert.equal(revisar.corpo.filter(evento => evento.tipo === 'final').length, 3);
      assert.equal(local.pedidos[0].corpo.model, 'modelo-teste'); assert.equal(local.pedidos[0].autorizacao, null);
      assert.equal((await req('ias/testar', { id: 'local-teste' })).corpo.ok, true);
      await req('ias/desligar', { id: 'local-teste' });
      assert.deepEqual((await req('catalogo')).corpo.conectores.map(item => item.id), ['claude', 'codex']);
    }, { ias: [{ id: 'local-teste', nome: 'Local de teste', endereco: local.endereco, modelo: 'modelo-teste', ligado: true }] });
  } finally { await local.fechar(); }
});

test('IA paga: nasce desligada, exige aceitar o custo e um teto diário, conta os pedidos, não segue redirecionamento com a chave e nunca mostra a chave', async () => {
  const chamadas = [];
  let redirecionar = false;
  const buscarIa = async (url, opcoes) => { chamadas.push({ url, opcoes }); if (redirecionar) return new Response(null, { status: 302, headers: { location: 'https://outro.exemplo.com' } }); return new Response(JSON.stringify({ choices: [{ message: { content: 'Paga respondeu.' } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  process.env.INTEGREX_TESTE_CHAVE = 'chave-secreta-de-teste';
  try {
    await preparar(async ({ req }) => {
      assert.equal((await req('ias/ligar', { id: 'paga' })).status, 400);
      assert.equal((await req('ias/ligar', { id: 'paga', aceitoCusto: true })).status, 400, 'Sem teto diário.');
      const ligada = await req('ias/ligar', { id: 'paga', aceitoCusto: true, limiteDiario: 2 });
      assert.equal(ligada.status, 200);
      assert.doesNotMatch(JSON.stringify(ligada.corpo), /chave-secreta-de-teste/);
      assert.equal(ligada.corpo[0].chaveConfigurada, true);
      assert.equal((await req('ias/testar', { id: 'paga' })).corpo.ok, true); assert.equal(chamadas.length, 0, 'Testar não faz chamada paga.');
      for (let vez = 0; vez < 2; vez++) assert.equal((await req('enviar', { pedido: 'Oi', modo: 'ia:paga' })).corpo.find(evento => evento.tipo === 'final').texto, 'Paga respondeu.');
      assert.equal(chamadas[0].opcoes.redirect, 'manual'); assert.equal(chamadas[0].opcoes.headers.authorization, 'Bearer chave-secreta-de-teste');
      const terceira = await req('enviar', { pedido: 'Oi', modo: 'ia:paga' });
      assert.equal(terceira.corpo.find(evento => evento.tipo === 'erro').erro.codigo, 'limite_diario');
      assert.equal(chamadas.length, 2, 'O teto barra antes de chamar.');
    }, { ias: [{ id: 'paga', nome: 'Paga', endereco: 'https://api.exemplo.com/v1', modelo: 'm', variavelChave: 'INTEGREX_TESTE_CHAVE', ligado: false }], buscarIa });
    redirecionar = true;
    await preparar(async ({ req }) => {
      const resposta = await req('enviar', { pedido: 'Oi', modo: 'ia:paga' });
      assert.equal(resposta.corpo.find(evento => evento.tipo === 'erro').erro.codigo, 'redirecionado');
      assert.equal(chamadas.at(-1).opcoes.redirect, 'manual');
    }, { ias: [{ id: 'paga', nome: 'Paga', endereco: 'https://api.exemplo.com/v1', modelo: 'm', variavelChave: 'INTEGREX_TESTE_CHAVE', ligado: true, limiteDiario: 5 }], buscarIa });
    delete process.env.INTEGREX_TESTE_CHAVE;
    await preparar(async ({ req }) => {
      const resposta = await req('enviar', { pedido: 'Oi', modo: 'ia:paga' });
      assert.match(resposta.corpo.find(evento => evento.tipo === 'erro').erro.mensagem, /INTEGREX_TESTE_CHAVE não está definida/);
    }, { ias: [{ id: 'paga', nome: 'Paga', endereco: 'https://api.exemplo.com/v1', modelo: 'm', variavelChave: 'INTEGREX_TESTE_CHAVE', ligado: true, limiteDiario: 5 }], buscarIa });
  } finally { delete process.env.INTEGREX_TESTE_CHAVE; }
});

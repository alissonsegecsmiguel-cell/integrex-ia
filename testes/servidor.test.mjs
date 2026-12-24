import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, request } from 'node:http';
import { criarServidor, sistemaExistente } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { criarDados, gravarAtomico, validarId } from '../src/dados.mjs';

async function preparar(contexto, lista) {
  const pasta = await mkdtemp(join(tmpdir(), 'integrex-ia-teste-'));
  const conectores = lista ?? [criarSimulado({ id: 'claude', nome: 'IA A' }), criarSimulado({ id: 'codex', nome: 'IA B' }), criarSimulado()];
  const sistema = await criarServidor({ porta: 0, conectores, pastaDados: pasta });
  const sessao = await (await fetch(`${sistema.endereco}/api/sessao`)).json();
  const cabecalhos = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': sessao.codigo };
  contexto.after(async () => {
    await sistema.fechar();
    if (!resolve(pasta).startsWith(resolve(tmpdir()) + sep) || !pasta.split(sep).at(-1).startsWith('integrex-ia-teste-')) throw new Error('Pasta de teste inesperada.');
    await rm(pasta, { recursive: true, force: true });
  });
  return { ...sistema, cabecalhos, pasta };
}

test('Servidor aceita apenas Host, Origin e código de sessão locais; CSP é restrita', async contexto => {
  const sistema = await preparar(contexto);
  const pedido = { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: 'teste' }) };
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { ...pedido, headers: { ...sistema.cabecalhos, origin: 'https://outro.example' } })).status, 403);
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { ...pedido, headers: { ...sistema.cabecalhos, 'x-ix-sessao': '' } })).status, 403);
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { ...pedido, headers: { ...sistema.cabecalhos, origin: '' } })).status, 403);
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { ...pedido, headers: { ...sistema.cabecalhos, 'x-ix-sessao': 'g'.repeat(64) } })).status, 403);
  const hostInvalido = await new Promise((concluir, rejeitar) => {
    const pedidoHost = request(`${sistema.endereco}/api/sessao`, { headers: { Host: 'outro.example' } }, resposta => { resposta.resume(); concluir(resposta.statusCode); });
    pedidoHost.on('error', rejeitar);
    pedidoHost.end();
  });
  assert.equal(hostInvalido, 403);
  const resposta = await fetch(sistema.endereco);
  assert.match(resposta.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(resposta.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('Terceira IA acrescentada só à lista aparece em regras, modos, uso e responde', async contexto => {
  const sistema = await preparar(contexto);
  const opcoes = { headers: sistema.cabecalhos };
  const lista = await (await fetch(`${sistema.endereco}/api/conectores`, opcoes)).json();
  assert.ok(lista.conectores.some(conector => conector.id === 'terceira-ia'));
  assert.ok(lista.modos.some(modo => modo.id === 'ia:terceira-ia'));
  const regras = await (await fetch(`${sistema.endereco}/api/regras`, opcoes)).json();
  assert.ok(regras.ias.some(conector => conector.id === 'terceira-ia'));
  const uso = await (await fetch(`${sistema.endereco}/api/uso`, { method: 'POST', headers: sistema.cabecalhos, body: '{}' })).json();
  assert.ok(uso.some(conector => conector.id === 'terceira-ia' && conector.estado === 'não informado'));
  const atualizar = await fetch(`${sistema.endereco}/api/regras`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ regras: [{ nome: 'Terceira', ia: 'terceira-ia', palavras: ['teste'], peso: 1 }] }) });
  assert.equal(atualizar.status, 200);
  const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: 'teste' }) });
  const eventos = (await resposta.text()).trim().split('\n').map(linha => JSON.parse(linha));
  assert.equal(eventos[0].conector, 'terceira-ia');
  assert.equal(eventos.at(-1).tipo, 'final');
});

test('Conversa, agente e configuração persistem; nome malicioso e envio grande são recusados', async contexto => {
  const sistema = await preparar(contexto);
  const mensagem = 'ação "aspas" & 100%\n'.padEnd(50_000, 'á');
  const salvar = await fetch(`${sistema.endereco}/api/conversas/exemplo`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ titulo: 'Conversa fictícia', mensagens: [{ papel: 'usuario', texto: mensagem }] }) });
  assert.equal(salvar.status, 200);
  const conversa = await (await fetch(`${sistema.endereco}/api/conversas/exemplo`, { headers: sistema.cabecalhos })).json();
  assert.equal(conversa.mensagens[0].texto, mensagem);
  const invalidos = await fetch(`${sistema.endereco}/api/conversas/%2e%2e%5carquivo`, { method: 'PUT', headers: sistema.cabecalhos, body: '{}' });
  assert.equal(invalidos.status, 400);
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: 'a'.repeat(400_001) }) })).status, 413);
  const agentes = await (await fetch(`${sistema.endereco}/api/agentes`, { headers: sistema.cabecalhos })).json();
  assert.equal(agentes[0].id, 'copywriter');
  const config = await (await fetch(`${sistema.endereco}/api/configuracoes`, { headers: sistema.cabecalhos })).json();
  assert.equal(config.historico, 6);
  assert.equal(config.limiteContexto, 12_000);
  assert.equal((await readdir(join(sistema.pasta, 'conversas'))).some(nome => nome.endsWith('.tmp')), false);
});

test('Cancelamento pelo servidor encerra o pedido em andamento, incluindo fechamento da conexão', async contexto => {
  const sistema = await preparar(contexto, [criarSimulado({ esperaMs: 30_000 })]);
  const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: 'teste' }) });
  const leitor = resposta.body.getReader();
  const inicio = JSON.parse(new TextDecoder().decode((await leitor.read()).value).trim());
  assert.equal((await fetch(`${sistema.endereco}/api/cancelar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ id: inicio.id }) })).status, 200);
  let texto = '';
  for (;;) { const parte = await leitor.read(); if (parte.done) break; texto += new TextDecoder().decode(parte.value); }
  assert.match(texto, /cancelado/);
  assert.equal((await fetch(`${sistema.endereco}/api/cancelar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ id: inicio.id }) })).status, 404);
});

test('Dados iniciais não sobrescrevem arquivos existentes; gravação atômica deixa JSON completo', async contexto => {
  const sistema = await preparar(contexto);
  const arquivo = join(sistema.pasta, 'regras.json');
  await gravarAtomico(arquivo, '[{"preservar":true}]');
  await criarDados(sistema.pasta, fileURLToPath(new URL('../exemplos/', import.meta.url)), []);
  assert.deepEqual(JSON.parse(await readFile(arquivo, 'utf8')), [{ preservar: true }]);
  for (const id of ['../arquivo', 'nome.json', 'C:\\arquivo', 'a/b', '']) assert.throws(() => validarId(id));
});

test('Porta ocupada pelo próprio sistema é reconhecida; outro programa não é confundido', async contexto => {
  const sistema = await preparar(contexto);
  const porta = sistema.servidor.address().port;
  assert.equal(await sistemaExistente(porta), true);
  await assert.rejects(criarServidor({ porta, conectores: [criarSimulado()], pastaDados: sistema.pasta }), { code: 'EADDRINUSE' });
  const outro = createServer((pedido, resposta) => resposta.end('Outro programa'));
  await new Promise(concluir => outro.listen(0, '127.0.0.1', concluir));
  try { assert.equal(await sistemaExistente(outro.address().port), false); }
  finally { await new Promise(concluir => outro.close(concluir)); }
});

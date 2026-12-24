import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, request } from 'node:http';
import { criarServidor, sistemaExistente } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { criarDados, gravarAtomico, nomeConversa, validarId } from '../src/dados.mjs';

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

test('Automático mantém ChatGPT no seguimento, troca para Claude por regra e não herda IA em conversa nova', async contexto => {
  const recebidas = [];
  const conectores = ['claude', 'codex'].map(id => {
    const conector = criarSimulado({ id, texto: `Resposta fictícia de ${id}.` });
    const responder = conector.responder;
    conector.responder = opcoes => { recebidas.push({ id, mensagens: opcoes.mensagens }); return responder(opcoes); };
    return conector;
  });
  const sistema = await preparar(contexto, conectores);
  const enviar = async corpo => {
    const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify(corpo) });
    assert.equal(resposta.status, 200);
    const eventos = (await resposta.text()).trim().split('\n').map(linha => JSON.parse(linha));
    assert.equal(eventos.at(-1).tipo, 'final');
    return eventos[0];
  };
  const primeira = await enviar({ pedido: 'Crie um código em JavaScript' });
  assert.equal(primeira.conector, 'codex');
  const caminho = join(sistema.pasta, 'conversas', `${primeira.conversaId}.json`);
  const salva = JSON.parse(await readFile(caminho, 'utf8'));
  const atualizar = await fetch(`${sistema.endereco}/api/conversas/${primeira.conversaId}`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ titulo: salva.titulo, mensagens: salva.mensagens }) });
  assert.equal(atualizar.status, 200);
  const segunda = await enviar({ conversaId: primeira.conversaId, pedido: 'agora muda isso' });
  assert.equal(segunda.conector, 'codex');
  assert.equal(segunda.motivo, 'continuando a conversa');
  assert.deepEqual(recebidas[1].mensagens, [
    { papel: 'usuario', texto: 'Crie um código em JavaScript' },
    { papel: 'assistente', texto: 'Resposta fictícia de codex.' },
    { papel: 'usuario', texto: 'agora muda isso' }
  ]);
  const terceira = await enviar({ conversaId: primeira.conversaId, pedido: 'escreva a copy da página' });
  assert.equal(terceira.conector, 'claude');
  assert.match(terceira.motivo, /^Regras:/);
  assert.equal(recebidas[2].mensagens.length, 5);
  assert.deepEqual(recebidas[2].mensagens.slice(0, 3), recebidas[1].mensagens);
  assert.equal(recebidas[2].mensagens.at(-1).texto, 'escreva a copy da página');
  const atualizada = JSON.parse(await readFile(caminho, 'utf8'));
  assert.deepEqual(atualizada.mensagens.filter(mensagem => mensagem.papel === 'assistente').map(mensagem => mensagem.ia), ['codex', 'codex', 'claude']);
  assert.equal(atualizada.mensagens[3].motivo, 'continuando a conversa');
  const nova = await enviar({ pedido: 'quero fazer isso' });
  assert.equal(nova.conector, 'claude');
  assert.notEqual(nova.conversaId, primeira.conversaId);
  assert.deepEqual(recebidas[3].mensagens, [{ papel: 'usuario', texto: 'quero fazer isso' }]);
});

test('Empate e pedido sem histórico preservam a última resposta final, não uma IA com erro ou etapa descartada', async contexto => {
  const sistema = await preparar(contexto, [criarSimulado({ id: 'claude', erro: 'resposta_vazia' }), criarSimulado({ id: 'codex' }), criarSimulado()]);
  const enviar = async corpo => {
    const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify(corpo) });
    assert.equal(resposta.status, 200);
    return (await resposta.text()).trim().split('\n').map(linha => JSON.parse(linha));
  };
  const primeira = await enviar({ pedido: 'Início fictício', conector: 'terceira-ia' });
  const conversaId = primeira[0].conversaId;
  const regras = [{ nome: 'Uma', ia: 'claude', peso: 1, palavras: ['ajuste'] }, { nome: 'Outra', ia: 'codex', peso: 1, palavras: ['ajuste'] }];
  assert.equal((await fetch(`${sistema.endereco}/api/regras`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ regras }) })).status, 200);
  const empate = await enviar({ conversaId, pedido: 'ajuste' });
  assert.equal(empate[0].conector, 'terceira-ia');
  assert.equal(empate[0].motivo, 'continuando a conversa');
  const falha = await enviar({ conversaId, pedido: 'Tentativa fictícia', conector: 'claude' });
  assert.equal(falha.at(-1).tipo, 'erro');
  const caminho = join(sistema.pasta, 'conversas', `${conversaId}.json`);
  const salva = JSON.parse(await readFile(caminho, 'utf8'));
  salva.mensagens.push(
    { papel: 'assistente', ia: 'codex', texto: 'Parcial fictícia', final: false },
    { papel: 'assistente', ia: 'codex', texto: 'Descartada fictícia', descartada: true },
    { papel: 'assistente', ia: 'codex', texto: 'Etapa fictícia', etapa: true }
  );
  assert.equal((await fetch(`${sistema.endereco}/api/conversas/${conversaId}`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ titulo: salva.titulo, mensagens: salva.mensagens }) })).status, 200);
  const seguinte = await enviar({ conversaId, pedido: 'agora muda isso', semHistorico: true });
  assert.equal(seguinte[0].conector, 'terceira-ia');
  assert.equal(seguinte[0].motivo, 'continuando a conversa');
  assert.equal(seguinte.at(-1).tipo, 'final');
});

test('Configuração aceita modelo por esforço para qualquer conector e preserva o formato antigo', async contexto => {
  const entradas = [];
  const conector = criarSimulado();
  conector.modelosPadrao = { economico: 'modelo-leve', caprichado: 'modelo-completo' };
  const responder = conector.responder;
  conector.responder = opcoes => { entradas.push(opcoes); return responder(opcoes); };
  const sistema = await preparar(contexto, [conector]);
  const configuracoes = await (await fetch(`${sistema.endereco}/api/configuracoes`, { headers: sistema.cabecalhos })).json();
  assert.deepEqual(configuracoes.modelos[conector.id], conector.modelosPadrao);
  const configurar = modelos => fetch(`${sistema.endereco}/api/configuracoes`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ ...configuracoes, modelos: { [conector.id]: modelos } }) });
  assert.equal((await configurar({ economico: 'outro-leve', caprichado: 'outro-completo' })).status, 200);
  for (const esforco of ['economico', 'caprichado']) {
    const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: 'Teste fictício', esforco }) });
    assert.match(await resposta.text(), /"tipo":"final"/);
  }
  assert.deepEqual(entradas.map(entrada => entrada.modelo), ['outro-leve', 'outro-completo']);
  assert.deepEqual(entradas[0].modelos, { economico: 'outro-leve', caprichado: 'outro-completo' });
  assert.equal((await configurar('modelo-antigo')).status, 200);
  const legado = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: 'Teste fictício', esforco: 'caprichado' }) });
  await legado.text();
  assert.equal(entradas.at(-1).modelo, 'modelo-antigo');
  for (const modelos of [{ economico: '../invalido', caprichado: 'valido' }, { economico: 123 }, ['invalido']]) assert.equal((await configurar(modelos)).status, 400);
});

test('Conversa, agente e configuração persistem; nome malicioso e envio grande são recusados', async contexto => {
  const sistema = await preparar(contexto);
  const mensagem = 'ação "aspas" & 100%\n'.padEnd(50_000, 'á');
  const salvar = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: mensagem }) });
  assert.equal(salvar.status, 200);
  const inicio = JSON.parse((await salvar.text()).trim().split('\n')[0]);
  const conversa = await (await fetch(`${sistema.endereco}/api/conversas/${inicio.conversaId}`, { headers: sistema.cabecalhos })).json();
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
  const inicio = JSON.parse(new TextDecoder().decode((await leitor.read()).value).trim().split('\n')[0]);
  const arquivoConversa = join(sistema.pasta, 'conversas', `${inicio.conversaId}.json`);
  assert.equal(JSON.parse(await readFile(arquivoConversa, 'utf8')).mensagens.length, 1);
  assert.equal((await fetch(`${sistema.endereco}/api/conversas/${inicio.conversaId}`, { method: 'DELETE', headers: sistema.cabecalhos, body: JSON.stringify({ confirmado: true }) })).status, 409);
  assert.equal((await fetch(`${sistema.endereco}/api/cancelar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ id: inicio.id }) })).status, 200);
  let texto = '';
  for (;;) { const parte = await leitor.read(); if (parte.done) break; texto += new TextDecoder().decode(parte.value); }
  assert.match(texto, /cancelado/);
  assert.equal(JSON.parse(await readFile(arquivoConversa, 'utf8')).mensagens.length, 1);
  assert.equal((await fetch(`${sistema.endereco}/api/cancelar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ id: inicio.id }) })).status, 404);
});

test('Conversa nasce apenas no primeiro envio e cada resposta final atualiza o mesmo arquivo', async contexto => {
  const entradas = [];
  const conector = criarSimulado();
  const responder = conector.responder;
  conector.responder = opcoes => { entradas.push(opcoes.mensagens); return responder(opcoes); };
  const sistema = await preparar(contexto, [conector]);
  const enviar = async corpo => {
    const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify(corpo) });
    assert.equal(resposta.status, 200);
    return (await resposta.text()).trim().split('\n').map(linha => JSON.parse(linha));
  };
  assert.deepEqual(await readdir(join(sistema.pasta, 'conversas')), []);
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido: ' ' }) })).status, 400);
  assert.equal((await fetch(`${sistema.endereco}/api/conversas/nao-existe`, { method: 'PUT', headers: sistema.cabecalhos, body: JSON.stringify({ titulo: 'Rascunho', mensagens: [] }) })).status, 404);
  assert.deepEqual(await readdir(join(sistema.pasta, 'conversas')), []);
  const eventos = await enviar({ pedido: 'Crie uma ação: "teste" & 100%.' });
  const id = eventos[0].conversaId;
  assert.match(id, /^\d{4}-\d{2}-\d{2}-crie-uma-acao-teste-100$/);
  const caminho = join(sistema.pasta, 'conversas', `${id}.json`);
  assert.equal(JSON.parse(await readFile(caminho, 'utf8')).mensagens.length, 2);
  await enviar({ conversaId: id, pedido: 'Continue.', mensagens: [{ papel: 'usuario', texto: 'Histórico substituído na tela' }] });
  const atualizada = JSON.parse(await readFile(caminho, 'utf8'));
  assert.equal(atualizada.mensagens.length, 4);
  assert.equal(atualizada.mensagens.at(-1).papel, 'assistente');
  assert.equal(entradas[1][0].texto, 'Crie uma ação: "teste" & 100%.');
  assert.ok(!entradas[1].some(mensagem => mensagem.texto.includes('substituído')));
  await enviar({ conversaId: id, pedido: 'Pergunta solta.', semHistorico: true });
  assert.equal(entradas[2].length, 1);
  assert.equal(JSON.parse(await readFile(caminho, 'utf8')).mensagens.length, 6);
  assert.deepEqual(await readdir(join(sistema.pasta, 'conversas')), [`${id}.json`]);
});

test('Nomes usam a data de São Paulo e início sem acentos; colisões simultâneas nunca sobrescrevem', async contexto => {
  const sistema = await preparar(contexto);
  assert.equal(nomeConversa('Ação: "teste" & 100%', new Date('2026-12-25T01:00:00Z')), '2026-12-24-acao-teste-100');
  const dados = await criarDados(sistema.pasta, fileURLToPath(new URL('../exemplos/', import.meta.url)), []);
  const pedidos = ['Ação teste', 'AÇÃO TESTE!', 'Acao teste.'];
  const conversas = await Promise.all(pedidos.map(pedido => dados.iniciarConversa(pedido)));
  assert.equal(new Set(conversas.map(conversa => conversa.id)).size, pedidos.length);
  for (const [indice, conversa] of conversas.entries()) assert.equal((await dados.ler('conversas', conversa.id)).mensagens[0].texto, pedidos[indice]);
  assert.ok(conversas.some(conversa => conversa.id.endsWith('--2')));
  assert.ok(conversas.some(conversa => conversa.id.endsWith('--3')));
  assert.equal((await readdir(join(sistema.pasta, 'conversas'))).length, pedidos.length);
});

test('Lista lateral retorna apenas nomes e datas, sem abrir ou analisar JSON de conversa', async contexto => {
  const sistema = await preparar(contexto);
  const id = '2026-12-24-conversa-incompleta';
  await gravarAtomico(join(sistema.pasta, 'conversas', `${id}.json`), 'Arquivo sem JSON válido. '.repeat(100_000));
  const resposta = await fetch(`${sistema.endereco}/api/conversas`, { headers: sistema.cabecalhos });
  assert.equal(resposta.status, 200);
  const lista = await resposta.json();
  assert.equal(lista[0].id, id);
  assert.equal(lista[0].titulo, 'conversa incompleta');
  assert.ok(lista[0].atualizadaEm);
  assert.equal(Object.hasOwn(lista[0], 'mensagens'), false);
  assert.ok(JSON.stringify(lista).length < 300);
});

test('Excluir exige confirmação, apaga só a conversa escolhida e não recria arquivo excluído', async contexto => {
  const sistema = await preparar(contexto);
  const criar = async pedido => {
    const resposta = await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ pedido }) });
    return JSON.parse((await resposta.text()).trim().split('\n')[0]).conversaId;
  };
  const primeira = await criar('Primeira conversa fictícia');
  const segunda = await criar('Segunda conversa fictícia');
  const arquivoSegunda = join(sistema.pasta, 'conversas', `${segunda}.json`);
  const conteudoSegunda = await readFile(arquivoSegunda, 'utf8');
  const excluir = confirmado => fetch(`${sistema.endereco}/api/conversas/${primeira}`, { method: 'DELETE', headers: sistema.cabecalhos, body: JSON.stringify({ confirmado }) });
  for (const confirmado of [undefined, false, 'true']) assert.equal((await excluir(confirmado)).status, 400);
  assert.equal((await readdir(join(sistema.pasta, 'conversas'))).length, 2);
  assert.equal((await excluir(true)).status, 200);
  assert.deepEqual(await readdir(join(sistema.pasta, 'conversas')), [`${segunda}.json`]);
  assert.equal(await readFile(arquivoSegunda, 'utf8'), conteudoSegunda);
  assert.equal((await fetch(`${sistema.endereco}/api/enviar`, { method: 'POST', headers: sistema.cabecalhos, body: JSON.stringify({ conversaId: primeira, pedido: 'Não recriar' }) })).status, 404);
  const configuracoes = await readFile(join(sistema.pasta, 'configuracoes.json'), 'utf8');
  assert.equal((await fetch(`${sistema.endereco}/api/conversas/%2e%2e%5cconfiguracoes`, { method: 'DELETE', headers: sistema.cabecalhos, body: JSON.stringify({ confirmado: true }) })).status, 400);
  assert.equal(await readFile(join(sistema.pasta, 'configuracoes.json'), 'utf8'), configuracoes);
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

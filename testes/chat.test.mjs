import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { planejarModo } from '../src/modos.mjs';

async function preparar(acao, opcoes = {}) {
  return comPastaVazia(async pasta => {
    const chamadas = [];
    const conectores = ['claude', 'codex', 'terceira'].map((id, indice) => {
      const conector = criarSimulado({ id, nome: 'IA ' + (indice + 1) });
      conector.responder = async function* (entrada) {
        chamadas.push({ id, ...entrada });
        yield* (opcoes.responder?.(id, entrada, chamadas) ?? criarSimulado({ texto: 'Resposta de ' + id }).responder(entrada));
      };
      return conector;
    });
    let aberta;
    const sistema = await criarServidor({ porta: 0, pastaDados: pasta, conectores, abrirPasta: async caminho => { aberta = caminho; } });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = (rota, metodo = 'GET', corpo) => fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) });
      const enviar = async corpo => { const resposta = await req('enviar', 'POST', corpo); assert.equal(resposta.status, 200, await (resposta.status === 200 ? '' : resposta.text())); return (await resposta.text()).trim().split('\n').map(JSON.parse); };
      await acao({ pasta, req, enviar, chamadas, conectores, aberta: () => aberta });
    } finally { await sistema.fechar(); }
  });
}

test('Os cinco modos persistem respostas finais e preferir define o contexto seguinte', async () => preparar(async ({ enviar, req, pasta, chamadas }) => {
  for (const modo of ['automatico', 'ia:claude', 'ia:codex', 'comparar', 'revisar']) {
    const eventos = await enviar({ pedido: 'Pedido de teste', modo, participantes: ['claude', 'codex'] });
    assert.equal(eventos.filter(item => item.tipo === 'final').length, modo === 'revisar' ? 3 : modo === 'comparar' ? 2 : 1);
    const conversa = await (await req('conversas/' + eventos[0].conversaId)).json();
    assert.equal(conversa.mensagens.filter(item => item.papel === 'assistente' && !item.etapa && !item.descartada).length, 1);
    if (modo === 'comparar') {
      const resposta = conversa.mensagens.find(item => item.ia === 'codex');
      assert.equal((await req('preferencias', 'POST', { conversaId: conversa.id, respostaId: resposta.id })).status, 200);
      const preferencias = JSON.parse(await readFile(join(pasta, 'preferencias.json'), 'utf8'));
      assert.equal(preferencias.at(-1).ia, 'codex');
      const seguinte = await enviar({ conversaId: conversa.id, pedido: 'agora muda isso' });
      assert.equal(seguinte[0].conector, 'codex');
      assert.equal(seguinte[0].motivo, 'continuando a conversa');
      assert.equal(chamadas.at(-1).mensagens.filter(item => item.papel === 'assistente').length, 1);
      assert.equal(chamadas.at(-1).mensagens[1].texto, resposta.texto);
    }
  }
}));

test('Comparação realmente inicia as duas chamadas antes de qualquer uma terminar; falha isolada não aborta a outra', async () => {
  let liberar;
  const barreira = new Promise(concluir => { liberar = concluir; });
  await preparar(async ({ enviar, chamadas }) => {
    const eventos = await enviar({ pedido: 'Teste', modo: 'comparar' });
    assert.equal(chamadas.length, 2);
    assert.equal(eventos.filter(item => item.tipo === 'final').length, 1);
    assert.equal(eventos.find(item => item.tipo === 'erro').conector, 'claude');
    assert.equal(eventos.at(-1).conversa.mensagens.find(item => item.ia === 'codex').descartada, false);
  }, { responder: async function* (id, entrada, chamadas) {
    if (chamadas.length === 2) liberar();
    await barreira;
    yield* criarSimulado(id === 'claude' ? { erro: 'sem_internet' } : {}).responder(entrada);
  } });
});

test('Revisão envia só pedido e primeira resposta à crítica, e só pedido, primeira resposta e crítica à final', async () => preparar(async ({ enviar, chamadas, req }) => {
  const anterior = await enviar({ pedido: 'Histórico que não deve ir à crítica', conector: 'codex' });
  const eventos = await enviar({ pedido: 'Pedido atual', conversaId: anterior[0].conversaId, modo: 'revisar', participantes: ['terceira', 'claude'] });
  const etapas = chamadas.slice(-3);
  assert.deepEqual(etapas.map(item => item.id), ['terceira', 'claude', 'terceira']);
  assert.equal(etapas[0].mensagens.length, 3);
  assert.equal(etapas[1].mensagens.length, 1);
  assert.match(etapas[1].instrucoes, /até 8 pontos curtos/);
  assert.doesNotMatch(JSON.stringify(etapas.slice(1)), /Histórico que não/);
  assert.match(etapas[2].mensagens[0].texto, /Crítica:/);
  const conversa = await (await req('conversas/' + eventos[0].conversaId)).json();
  assert.equal(conversa.mensagens.at(-1).etapa, false);
  assert.equal(conversa.mensagens.at(-2).etapa, true);
}));

for (const modo of ['automatico', 'ia:claude', 'ia:codex', 'comparar', 'revisar']) {
  const quantidade = modo === 'revisar' ? 3 : modo === 'comparar' ? 2 : 1;
  for (let etapa = 1; etapa <= quantidade; etapa++) {
    for (const tipo of ['erro', 'cancelar']) test(modo + ': ' + tipo + ' na chamada ' + etapa + ' não grava parcial como final', async () => {
      let numero = 0;
      await preparar(async ({ enviar, req }) => {
        const eventos = await enviar({ pedido: 'Teste', modo, participantes: ['claude', 'codex'] });
        assert.ok(eventos.some(item => item.tipo === 'erro'));
        const conversa = await (await req('conversas/' + eventos[0].conversaId)).json();
        assert.ok(!conversa.mensagens.some(item => item.texto === 'Parcial descartada'));
        if (modo === 'revisar' && etapa > 1) {
          assert.match(eventos.find(item => item.tipo === 'aviso').mensagem, /primeira resposta/);
          assert.equal(conversa.mensagens.find(item => item.fase === 'rascunho').etapa, false);
        }
      }, { responder: async function* (id, entrada) {
        numero++;
        if (numero === etapa) {
          yield { tipo: 'texto', texto: 'Parcial descartada' };
          if (tipo === 'cancelar') {
            const controlador = new AbortController(); controlador.abort();
            yield* criarSimulado().responder({ ...entrada, sinal: controlador.signal });
          } else yield* criarSimulado({ erro: 'sem_internet' }).responder(entrada);
        } else yield* criarSimulado().responder(entrada);
      } });
    });
  }
}

test('Cancelar pelo endpoint aborta todos os participantes de uma comparação', async () => preparar(async ({ req }) => {
  const resposta = await req('enviar', 'POST', { pedido: 'Teste', modo: 'comparar' });
  const leitor = resposta.body.getReader();
  const primeira = new TextDecoder().decode((await leitor.read()).value);
  const inicio = JSON.parse(primeira.split('\n')[0]);
  await req('cancelar', 'POST', { id: inicio.id });
  let texto = primeira;
  for (;;) { const parte = await leitor.read(); if (parte.done) break; texto += new TextDecoder().decode(parte.value); }
  assert.ok((texto.match(/cancelado/g) ?? []).length >= 2);
}, { responder: (id, entrada) => criarSimulado({ esperaMs: 30_000 }).responder(entrada) }));

test('Agente escolhe IA no Automático, mas não substitui modo manual, comparação ou ordem de revisão', async () => preparar(async ({ req, enviar, chamadas }) => {
  await req('agentes/teste', 'PUT', { texto: 'Nome: Exemplo\nDescrição: Genérico\nIA: terceira\n\nResponda diretamente.' });
  const eventos = await enviar({ pedido: 'Teste', agente: 'teste' }); assert.equal(eventos[0].conector, 'terceira');
  await enviar({ pedido: 'Teste', agente: 'teste', modo: 'ia:codex' }); assert.equal(chamadas.at(-1).id, 'codex'); assert.equal(chamadas.at(-1).instrucoes, 'Responda diretamente.');
  await enviar({ pedido: 'Teste', agente: 'teste', modo: 'revisar', participantes: ['codex', 'claude'] }); assert.deepEqual(chamadas.slice(-3).map(item => item.id), ['codex', 'claude', 'codex']);
}));

test('Refazer preserva original e não envia a resposta refeita nem duplicatas como contexto, inclusive ao refazer de novo', async () => preparar(async ({ enviar, req, chamadas }) => {
  const eventos = await enviar({ pedido: 'Pedido original', modo: 'ia:claude' });
  const conversaId = eventos[0].conversaId;
  let conversa = await (await req('conversas/' + conversaId)).json();
  const original = conversa.mensagens.at(-1);
  await enviar({ conversaId, pedido: 'Outro pedido', modo: 'ia:claude' });
  await enviar({ conversaId, refazerRespostaId: original.id, modo: 'ia:codex' });
  assert.deepEqual(chamadas.at(-1).mensagens, [{ papel: 'usuario', texto: 'Pedido original' }]);
  conversa = await (await req('conversas/' + conversaId)).json();
  await enviar({ conversaId, refazerRespostaId: conversa.mensagens.at(-1).id, modo: 'ia:claude' });
  assert.deepEqual(chamadas.at(-1).mensagens, [{ papel: 'usuario', texto: 'Pedido original' }]);
  assert.equal(conversa.mensagens.find(item => item.id === original.id).texto, original.texto);
}));

test('Salvar valida nomes, conserva só o texto, nunca sobrescreve, abre somente a pasta fixa e não gera chamadas', async () => preparar(async ({ req, pasta, aberta, chamadas }) => {
  const texto = '<script>não executa</script>\nTexto';
  for (const arquivo of ['resposta.md', 'resposta-2.md', 'resposta.txt']) {
    const resultado = await (await req('salvos', 'POST', { nome: 'resposta', extensao: arquivo.endsWith('.txt') ? 'txt' : 'md', texto })).json();
    assert.equal(resultado.arquivo, arquivo); assert.equal(await readFile(join(pasta, 'salvos', arquivo), 'utf8'), texto);
  }
  for (const nome of ['../fora', '..\\fora', 'C:\\fora', 'nome.txt', 'CON', 'nul', '<img>', '', 'a'.repeat(81)]) assert.equal((await req('salvos', 'POST', { nome, texto })).status, 400);
  assert.equal((await req('salvos', 'POST', { nome: 'valido', extensao: 'exe', texto })).status, 400);
  assert.equal((await req('salvos/abrir-pasta', 'POST', { caminho: 'C:\\outro' })).status, 200); assert.equal(aberta(), join(pasta, 'salvos')); assert.equal(chamadas.length, 0);
}));

test('Renomear muda somente o arquivo escolhido, a lista continua sem ler JSONs e a exclusão pede confirmação', async () => preparar(async ({ enviar, req, pasta }) => {
  const evento = await enviar({ pedido: 'Primeiro título' }); const id = evento[0].conversaId;
  const novo = await (await req('conversas/' + id + '/renomear', 'POST', { titulo: 'Outro título' })).json();
  assert.notEqual(novo.id, id); assert.match(novo.id, /outro-titulo/);
  assert.equal((await req('conversas')).status, 200);
  assert.deepEqual((await readdir(join(pasta, 'conversas'))), [novo.id + '.json']);
  assert.equal((await req('conversas/' + novo.id, 'DELETE', {})).status, 400);
  assert.equal((await req('conversas/' + novo.id, 'DELETE', { confirmado: true })).status, 200);
}));

test('Catálogo da tela não espera login ou leitura de uso; falha no uso não quebra o chat', async () => preparar(async ({ req, conectores, enviar }) => {
  conectores[0].situacao = () => new Promise(() => {}); conectores[0].uso = async () => { throw new Error('offline'); };
  const resposta = await Promise.race([req('catalogo'), new Promise((concluir, rejeitar) => { const timer = setTimeout(() => rejeitar(new Error('Catálogo bloqueado')), 1000); timer.unref(); })]);
  assert.equal(resposta.status, 200);
  assert.equal((await resposta.json()).modos.find(item => item.id === 'comparar').nome, 'Comparar');
  assert.equal((await req('uso', 'POST', {})).status, 200);
  assert.equal((await enviar({ pedido: 'Teste', modo: 'ia:codex' })).at(-1).tipo, 'final');
}));

test('Planos recusam participantes repetidos, inexistentes e conector pago', () => {
  const lista = [criarSimulado({ id: 'a' }), criarSimulado({ id: 'b' }), { ...criarSimulado({ id: 'pago' }), tipo: 'api' }];
  for (const participantes of [['a', 'a'], ['a'], ['a', 'sumiu']]) assert.throws(() => planejarModo({ modo: 'comparar', participantes }, lista, {}));
  assert.throws(() => planejarModo({ modo: 'ia:pago' }, lista, {}), /pago desligado/);
});

test('Página inicial fica abaixo de 100 KB, usa só módulos locais e não interpreta HTML nem repete consulta em repouso', async () => {
  const arquivos = ['index.html', 'app.mjs', 'ui.mjs', 'formatar.mjs', 'uso-texto.mjs', 'dev.mjs', 'arquivos.mjs', 'design-system/tokens.css', 'design-system/componentes.css', 'design-system/icones.svg'];
  const conteudos = await Promise.all(arquivos.map(arquivo => readFile(new URL('../publico/' + arquivo, import.meta.url), 'utf8')));
  assert.ok(conteudos.reduce((total, texto) => total + Buffer.byteLength(texto), 0) <= 100_000);
  assert.doesNotMatch(conteudos.join('\n'), /innerHTML|outerHTML|insertAdjacentHTML|setInterval\s*\(|eval\s*\(/);
  assert.doesNotMatch(conteudos[0], /https?:/);
});

test('Previsão do Automático usa só as regras locais: não chama IA nem cria conversa', async () => preparar(async ({ req, pasta, chamadas }) => {
  const resposta = await req('previsao', 'POST', { pedido: 'Corrija o CSS desta página' });
  assert.equal(resposta.status, 200);
  assert.equal((await resposta.json()).ia, 'codex');
  assert.equal((await req('previsao', 'POST', { pedido: '   ' })).status, 400);
  assert.equal(chamadas.length, 0);
  assert.deepEqual(await readdir(join(pasta, 'conversas')).catch(() => []), []);
}));

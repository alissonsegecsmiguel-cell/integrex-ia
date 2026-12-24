import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { comPastaVazia, instrucaoBase } from '../src/conectores/comum.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { linhaAgora, montarEntrada } from '../src/contexto.mjs';
import { pedidoDeTroca } from '../src/troca.mjs';

const ias = [{ id: 'claude', nome: 'Claude' }, { id: 'codex', nome: 'ChatGPT', apelidos: ['chat gpt', 'gpt', 'codex'] }];

test('Troca pelo nome: cada linha da tabela, com "chat gpt" separado, erro de digitação e sem acento', () => {
  const casos = [
    ['Quero que o ChatGPT responda agora', 'refazer', 'codex'], ['Quero que o chat gpt responda agora.', 'refazer', 'codex'], ['quero q o chatgtp responda', 'refazer', 'codex'],
    ['passa pro Claude', 'refazer', 'claude'], ['passa pro claud', 'refazer', 'claude'], ['cláude responde', 'refazer', 'claude'], ['claude responde', 'refazer', 'claude'], ['manda isso pro gpt', 'refazer', 'codex'],
    ['ChatGPT, escreva uma headline', 'enviar', 'codex'], ['chat gpt: escreva uma headline para a padaria', 'enviar', 'codex'],
    ['Daqui pra frente usa o Claude', 'fixar', 'claude'], ['a partir de agora use o chatgpt', 'fixar', 'codex'],
    ['O que os dois acham?', 'os-dois', undefined], ['o que o claude e o chatgpt acham?', 'os-dois', undefined]
  ];
  for (const [frase, tipo, ia] of casos) { const troca = pedidoDeTroca(frase, ias); assert.equal(troca?.tipo, tipo, frase); assert.equal(troca?.ia, ia, frase); }
  for (const frase of ['Compare o ChatGPT com o Claude', 'o que é o Codex?', 'Qual a diferença entre GPT e Claude?', 'o claude sempre erra datas?', 'escreva um texto sobre o claude', 'que dia é hoje?', 'Me diga, que dia é hoje?', 'vale a pena um canal sobre filosofia?'])
    assert.equal(pedidoDeTroca(frase, ias), null, frase);
  assert.equal(pedidoDeTroca('passa pro ChatGPT', [ias[0]]), null, 'Com uma IA só, não há troca.');
});

test('Data: linha do computador, virada do dia, fuso e até 400 caracteres somados à instrução base; vai logo antes do pedido atual', () => {
  const instante = new Date('2026-12-24T19:19:00Z');
  assert.equal(linhaAgora(instante, 'America/Sao_Paulo'), 'Agora: quinta-feira, 24 de dezembro de 2026, 16:19 (horário do computador).');
  assert.equal(linhaAgora(instante, 'Asia/Tokyo'), 'Agora: sexta-feira, 25 de dezembro de 2026, 04:19 (horário do computador).');
  assert.match(linhaAgora(new Date('2026-12-25T02:59:00Z'), 'America/Sao_Paulo'), /quinta-feira, 24 de dezembro de 2026, 23:59/);
  assert.match(linhaAgora(new Date('2026-12-25T03:01:00Z'), 'America/Sao_Paulo'), /sexta-feira, 25 de dezembro de 2026, 00:01/);
  assert.match(linhaAgora(new Date('2027-01-01T00:00:00')), /1 de janeiro de 2027, 00:00/, 'Sem fuso informado, usa o do computador.');
  const frase = instrucaoBase.split('\n').at(-1);
  assert.match(frase, /INTEGREX\.IA/); assert.match(frase, /não sabe/);
  assert.ok(frase.length + linhaAgora(instante).length <= 400, String(frase.length + linhaAgora(instante).length));
  const entrada = montarEntrada('', [{ papel: 'usuario', texto: 'P1' }, { papel: 'assistente', texto: 'R1' }, { papel: 'usuario', texto: 'P2' }], 'BASE', '', linhaAgora(instante));
  assert.ok(entrada.indexOf('R1') < entrada.indexOf('Agora:') && entrada.indexOf('Agora:') < entrada.indexOf('[Pedido]\nP2'));
  assert.equal(entrada.split('Agora:').length, 2);
});

async function preparar(acao) {
  return comPastaVazia(async raiz => {
    const pastaDados = join(raiz, 'dados');
    const registro = [];
    const usos = { claude: 'ok', codex: 'ok' };
    const conectores = ias.map(ia => {
      const conector = Object.assign(criarSimulado({ id: ia.id, nome: ia.nome, texto: 'Resposta de ' + ia.nome }), { tipo: 'plano', apelidos: ia.apelidos });
      const responder = conector.responder;
      conector.responder = async function* (opcoes) { registro.push({ ia: ia.id, mensagens: opcoes.mensagens }); yield* responder.call(this, opcoes); };
      conector.usoAtual = () => ({ nivel: usos[ia.id], restantePercentual: usos[ia.id] === 'esgotado' ? 0 : 80, janelas: [] });
      return conector;
    });
    const sistema = await criarServidor({ porta: 0, pastaDados, conectores });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, metodo = 'GET', corpo) => { const r = await fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return r.json(); };
      let conversaId;
      const enviar = async (pedido, extra = {}) => {
        const r = await fetch(sistema.endereco + '/api/enviar', { method: 'POST', headers, body: JSON.stringify({ pedido, conversaId, modo: 'automatico', ...extra }) });
        assert.equal(r.status, 200, await (r.status === 200 ? '' : r.text()));
        const eventos = (await r.text()).trim().split('\n').map(linha => JSON.parse(linha));
        conversaId = eventos[0].conversaId;
        return eventos;
      };
      const conversa = () => req('conversas/' + conversaId);
      const nova = () => { conversaId = undefined; };
      await acao({ enviar, conversa, nova, registro, usos, req });
    } finally { await sistema.fechar(); }
  });
}

test('Sequência do Alisson: Claude responde, "quero que o chat gpt responda agora" refaz a mesma pergunta no ChatGPT, e a frase não vai para ninguém', () => preparar(async ({ enviar, conversa, registro, req }) => {
  await enviar('Me diga, que dia é hoje?');
  assert.equal(registro.at(-1).ia, 'claude');
  assert.equal((await req('previsao', 'POST', { pedido: 'Quero que o chat gpt responda agora.' })).troca, 'refazer');
  const eventos = await enviar('Quero que o chat gpt responda agora.');
  assert.equal(registro.length, 2);
  assert.equal(registro.at(-1).ia, 'codex');
  assert.deepEqual(registro.at(-1).mensagens, [{ papel: 'usuario', texto: 'Me diga, que dia é hoje?' }], 'O ChatGPT recebe a mesma pergunta; a frase de troca fica de fora.');
  assert.ok(!JSON.stringify(registro).includes('responda agora'));
  assert.equal(eventos.find(evento => evento.tipo === 'final').conector, 'codex');
  const salva = await conversa();
  const ultimas = salva.mensagens.slice(-2);
  assert.deepEqual([ultimas[0].comando, ultimas[0].texto], [true, 'Quero que o chat gpt responda agora.']);
  assert.equal(ultimas[1].ia, 'codex'); assert.equal(ultimas[1].motivo, 'você pediu o ChatGPT');
  // Depois da troca, a conversa continua com o ChatGPT (última IA), e a frase de troca nunca entra no histórico.
  await enviar('e amanhã?');
  assert.equal(registro.at(-1).ia, 'codex');
  assert.ok(!registro.at(-1).mensagens.some(mensagem => /chat gpt responda/.test(mensagem.texto)));
}));

test('Histórico entre IAs: a pergunta e a resposta do Claude chegam ao ChatGPT, e o contrário', () => preparar(async ({ enviar, registro }) => {
  await enviar('Primeira pergunta');
  await enviar('ChatGPT, escreva uma headline');
  assert.equal(registro.at(-1).ia, 'codex');
  assert.deepEqual(registro.at(-1).mensagens.slice(0, 2), [{ papel: 'usuario', texto: 'Primeira pergunta' }, { papel: 'assistente', texto: 'Resposta de Claude' }]);
  await enviar('Claude, resuma a headline');
  assert.equal(registro.at(-1).ia, 'claude');
  assert.ok(registro.at(-1).mensagens.some(mensagem => mensagem.papel === 'assistente' && mensagem.texto === 'Resposta de ChatGPT'));
  // Sem histórico: só o pedido vai.
  await enviar('Mais uma', { semHistorico: true });
  assert.deepEqual(registro.at(-1).mensagens, [{ papel: 'usuario', texto: 'Mais uma' }]);
}));

test('Fixar, próxima sem pergunta anterior, os dois, IA esgotada e comparação sem troca', () => preparar(async ({ enviar, conversa, nova, registro, usos }) => {
  // Sem pergunta anterior: o sistema responde sem gastar e a próxima vai para o ChatGPT (só a próxima).
  const certo = await enviar('passa pro ChatGPT');
  assert.equal(registro.length, 0);
  assert.equal(certo.find(evento => evento.tipo === 'final').texto, 'Certo, a próxima vai para o ChatGPT.');
  await enviar('Qual a capital da França?'); assert.equal(registro.at(-1).ia, 'codex');
  // Fixar: vale até mudar ou começar outra conversa.
  const fixo = await enviar('Daqui pra frente usa o Claude');
  assert.equal(registro.length, 1); assert.match(fixo.at(-1).texto, /daqui pra frente responde o Claude/);
  await enviar('outra pergunta'); await enviar('mais outra');
  assert.deepEqual(registro.slice(-2).map(item => item.ia), ['claude', 'claude']);
  assert.equal((await conversa()).fixada.ia, 'claude');
  nova(); await enviar('pergunta nova'); assert.equal(registro.at(-1).ia, 'claude', 'Conversa nova começa na IA padrão, sem fixação.');
  // Os dois: modo comparar, duas chamadas.
  const antes = registro.length;
  await enviar('O que os dois acham?');
  assert.deepEqual(registro.slice(antes).map(item => item.ia).sort(), ['claude', 'codex']);
  // IA esgotada: avisa, oferece a outra e não troca sozinho.
  usos.codex = 'esgotado';
  const total = registro.length;
  const aviso = await enviar('Quero que o ChatGPT responda agora');
  assert.equal(registro.length, total);
  assert.match(aviso.at(-1).texto, /ChatGPT está sem limite agora\. Nada foi trocado\. Para seguir com Claude/);
  // Comparação e pergunta sobre a IA: pergunta normal, sem troca.
  usos.codex = 'ok';
  await enviar('Compare o ChatGPT com o Claude');
  assert.equal(registro.length, total + 1);
  assert.equal(registro.at(-1).mensagens.at(-1).texto, 'Compare o ChatGPT com o Claude');
}));

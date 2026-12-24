import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { montarEntrada } from '../src/contexto.mjs';
import { blocoTom, lerTom, LIMITE_TOM } from '../src/tom.mjs';
import { executarModo } from '../src/modos.mjs';

const TOM = 'Fale de forma próxima, com frases curtas.';

async function preparar(acao, { semExemplo = false } = {}) {
  return comPastaVazia(async raiz => {
    const pastaDados = join(raiz, 'dados');
    const pastaExemplos = join(raiz, 'exemplos');
    await mkdir(join(pastaExemplos, 'agentes'), { recursive: true });
    const real = join(process.cwd(), 'exemplos');
    for (const nome of ['regras.json', 'ias.json', 'agentes/copywriter.md', ...(semExemplo ? [] : ['tom.md'])]) await writeFile(join(pastaExemplos, nome), await readFile(join(real, nome), 'utf8'));
    const registro = [];
    const conectores = ['claude', 'codex'].map(id => Object.assign(criarSimulado({ id, nome: id, registro }), { tipo: 'plano' }));
    const sistema = await criarServidor({ porta: 0, pastaDados, pastaExemplos, conectores });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, metodo = 'GET', corpo) => { const r = await fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return { status: r.status, corpo: r.headers.get('content-type')?.includes('ndjson') ? await r.text() : await r.json() }; };
      await acao({ req, registro, pastaDados, pastaExemplos });
    } finally { await sistema.fechar(); }
  });
}

test('Tom de voz: exemplo copiado só se não existir, enviado no chat, editável com limite e Voltar ao anterior', () => preparar(async ({ req, registro, pastaDados, pastaExemplos }) => {
  const exemplo = await readFile(join(pastaExemplos, 'tom.md'), 'utf8');
  assert.equal(await readFile(join(pastaDados, 'tom.md'), 'utf8'), exemplo, 'Primeira abertura copia o exemplo genérico.');
  const situacao = (await req('tom')).corpo;
  assert.equal(situacao.limite, 1500); assert.equal(situacao.temAnterior, false);
  // Com arquivo: o tom vai na resposta do chat.
  await req('enviar', 'POST', { pedido: 'oi', modo: 'ia:claude' });
  assert.equal(registro.at(-1).tom, exemplo.trim());
  // Edição: vale na mensagem seguinte; o anterior fica guardado.
  assert.equal((await req('tom', 'PUT', { texto: TOM })).corpo.temAnterior, true);
  await req('enviar', 'POST', { pedido: 'oi de novo', modo: 'ia:codex' });
  assert.equal(registro.at(-1).tom, TOM);
  // Grande demais: recusado ao salvar, nada muda.
  const grande = await req('tom', 'PUT', { texto: 'a'.repeat(LIMITE_TOM + 1) });
  assert.equal(grande.status, 400); assert.match(grande.corpo.erro, /1\.500/);
  assert.equal((await readFile(join(pastaDados, 'tom.md'), 'utf8')), TOM);
  // Voltar ao anterior troca os dois (e dá para voltar de novo).
  assert.equal((await req('tom/voltar', 'POST', {})).corpo.texto, exemplo);
  assert.equal((await req('tom/voltar', 'POST', {})).corpo.texto, TOM);
  // Vazio: segue sem tom.
  await req('tom', 'PUT', { texto: '   ' });
  await req('enviar', 'POST', { pedido: 'sem tom', modo: 'ia:claude' });
  assert.equal(registro.at(-1).tom, undefined);
  // Arquivo editado à mão acima do limite: não é usado (nunca cortado no meio) e a tela avisa.
  await writeFile(join(pastaDados, 'tom.md'), 'b'.repeat(LIMITE_TOM + 50));
  assert.equal((await req('tom')).corpo.grandeDemais, true);
  await req('enviar', 'POST', { pedido: 'grande', modo: 'ia:claude' });
  assert.equal(registro.at(-1).tom, undefined);
  // Sem arquivo: tudo como antes.
  await rm(join(pastaDados, 'tom.md'));
  assert.equal(await lerTom(pastaDados), '');
  await req('enviar', 'POST', { pedido: 'sem arquivo', modo: 'ia:claude' });
  assert.equal(registro.at(-1).tom, undefined);
}));

test('Tom de voz: agente com tom próprio vence e formato fixo vai sem o tom', () => preparar(async ({ req, registro, pastaDados }) => {
  await writeFile(join(pastaDados, 'tom.md'), TOM);
  await writeFile(join(pastaDados, 'agentes', 'formal.md'), 'Nome: Formal\nDescrição: Fala formal\nIA: claude\nTom: próprio\n\nResponda sempre em linguagem formal.\n');
  await req('enviar', 'POST', { pedido: 'oi', agente: 'formal' });
  assert.equal(registro.at(-1).tom, undefined, 'Agente com tom próprio: o tom pessoal não vai.');
  assert.match(registro.at(-1).instrucoes, /formal/);
  await req('enviar', 'POST', { pedido: 'oi', agente: 'copywriter' });
  assert.equal(registro.at(-1).tom, TOM, 'Agente sem tom próprio: o tom vai, e o bloco diz que o agente vale mais.');
  await req('enviar', 'POST', { pedido: 'Crie um arquivo com uma copy curta', modo: 'ia:claude', formatoArquivos: true });
  assert.equal(registro.at(-1).tom, undefined, 'Formato fixo (arquivos para criar): sem o tom.');
}, { semExemplo: true }));

test('Tom de voz: na revisão vai no rascunho e na versão final, nunca na crítica; bloco fixo antes do agente', async () => {
  const registro = [];
  const [autor, revisor] = ['claude', 'codex'].map(id => criarSimulado({ id, nome: id, registro }));
  await executarModo({ plano: { modo: 'revisar', participantes: [autor, revisor], motivo: '' }, contexto: [{ papel: 'usuario', texto: 'p' }], pedido: 'p', instrucoes: '', tom: TOM, configuracoes: {}, esforco: 'economico', sinal: new AbortController().signal, grupo: 'g', emitir() {}, guardar: async () => {}, atualizar: async () => {} });
  assert.deepEqual(registro.map(opcoes => opcoes.tom), [TOM, undefined, TOM]);
  const entrada = montarEntrada('Instrução do agente', [{ papel: 'usuario', texto: 'Pedido' }], 'BASE', blocoTom(TOM));
  assert.ok(entrada.indexOf('BASE') < entrada.indexOf('[Tom de voz]') && entrada.indexOf('[Fim do tom de voz]') < entrada.indexOf('[Instruções do agente]') && entrada.indexOf('[Instruções do agente]') < entrada.indexOf('[Pedido]'));
  assert.match(blocoTom(TOM), /pedido atual e as instruções do agente valem mais/);
  assert.equal(montarEntrada('', [{ papel: 'usuario', texto: 'x' }], 'BASE', blocoTom('')), montarEntrada('', [{ papel: 'usuario', texto: 'x' }], 'BASE'), 'Sem tom, a entrada é a mesma de antes.');
});

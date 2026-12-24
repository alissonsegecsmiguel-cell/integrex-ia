import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argumentosCodex, criarCodex } from '../src/conectores/codex.mjs';
import { ajustarCatalogo, modelosCodex, modelosPorEsforco, prepararCatalogoCodex, versaoCompativel } from '../src/conectores/catalogo-codex.mjs';
import { comPastaVazia, respostaCli } from '../src/conectores/comum.mjs';
import { classificarErro, resumirDiagnostico } from '../src/erros.mjs';
import { conferir } from '../scripts/conferir-motores.mjs';

const catalogo = { models: [...Object.values(modelosCodex), 'modelo-ficticio'].map(slug => ({ slug, tool_mode: 'code_mode_only', apply_patch_tool_type: 'freeform', preservado: true })) };
const programa = { comando: process.execPath, prefixo: [fileURLToPath(new URL('./apoio/processo.mjs', import.meta.url))] };

test('Codex 0.180.0: modelos explícitos por esforço, pesquisa desligada, sem subagentes e read-only com aprovação never', () => {
  for (const esforco of ['economico', 'caprichado']) {
    const argumentos = argumentosCodex('pasta-vazia', { esforco, catalogo: 'catalogo-ficticio.json' });
    assert.equal(argumentos[argumentos.indexOf('--model') + 1], modelosCodex[esforco]);
    assert.equal(argumentos[argumentos.indexOf('--web-search') + 1], 'disabled');
    assert.equal(argumentos[argumentos.indexOf('-s') + 1], 'read-only');
    assert.ok(argumentos.includes('--no-subagents'));
    assert.ok(argumentos.includes('approval_policy="never"'));
    for (const recurso of ['code_mode_host', 'view_image', 'sleep_tool', 'multi_agent_v2']) assert.ok(argumentos.some((argumento, indice) => argumento === '--disable' && argumentos[indice + 1] === recurso));
    assert.ok(argumentos.includes('model_catalog_json="catalogo-ficticio.json"'));
    assert.equal(argumentos.some(argumento => /service[_-]tier|dangerously|danger-full-access/.test(argumento)), false);
  }
  assert.equal(argumentosCodex('pasta-vazia', { modelo: 'modelo-ficticio' }).includes('modelo-ficticio'), true);
  assert.deepEqual(modelosPorEsforco({ economico: 'modelo-ficticio', caprichado: null }), { economico: 'modelo-ficticio', caprichado: modelosCodex.caprichado });
  assert.deepEqual(modelosPorEsforco('modelo-ficticio'), { economico: 'modelo-ficticio', caprichado: 'modelo-ficticio' });
  for (const versao of ['codex-cli 0.128.0', '0.179.9', 'inválida']) assert.equal(versaoCompativel(versao), false);
  for (const versao of ['codex-cli 0.180.0', '0.181.1', '1.0.0']) assert.equal(versaoCompativel(versao), true);
});

test('Catálogo ajustado seleciona só os modelos usados, anula ferramentas e preserva o catálogo de origem', () => {
  const ajustado = ajustarCatalogo(catalogo, ['gpt-6-luna', 'gpt-6-luna']);
  assert.deepEqual(ajustado.models, [{ slug: 'gpt-6-luna', tool_mode: null, apply_patch_tool_type: null, preservado: true, experimental_supported_tools: [], supports_search_tool: false }]);
  assert.equal(catalogo.models[0].tool_mode, 'code_mode_only');
  assert.throws(() => ajustarCatalogo(catalogo, ['modelo-ausente']), erro => erro.erro.codigo === 'modelo_indisponivel');
  assert.throws(() => ajustarCatalogo({}, ['gpt-6-luna']), /inválido/);
});

test('Catálogo em dados é reaproveitado e refeito quando a versão ou modelos usados mudam', async () => {
  await comPastaVazia(async pastaDados => {
    let chamadas = 0;
    const executarPrograma = async (executavel, argumentos) => {
      assert.deepEqual(argumentos, ['debug', 'models', '--bundled']);
      chamadas++;
      return { codigo: 0, stdout: JSON.stringify(catalogo) };
    };
    const opcoes = { programa, pastaDados, executarPrograma, versao: 'codex-cli 0.180.0', modelos: Object.values(modelosCodex) };
    const arquivo = await prepararCatalogoCodex(opcoes);
    assert.equal(arquivo, join(pastaDados, 'codex-catalogo.json'));
    assert.equal((await prepararCatalogoCodex(opcoes)), arquivo);
    assert.equal(chamadas, 1);
    await prepararCatalogoCodex({ ...opcoes, versao: 'codex-cli 0.181.0' });
    assert.equal(chamadas, 2);
    await prepararCatalogoCodex({ ...opcoes, modelos: ['modelo-ficticio'] });
    assert.equal(chamadas, 3);
    const salvo = JSON.parse(await readFile(arquivo, 'utf8'));
    assert.deepEqual(salvo.models.map(modelo => modelo.slug), ['modelo-ficticio']);
    assert.equal(salvo.integrex.versao, opcoes.versao);
  });
});

function simularCodex(chamadas, versao = 'codex-cli 0.180.0') {
  return async (executavel, argumentos, opcoes) => {
    chamadas.push(argumentos);
    if (argumentos[0] === '--version') return { codigo: 0, stdout: versao };
    if (argumentos[0] === 'login') return { codigo: 0, stdout: 'Logged in using ChatGPT', stderr: '' };
    if (argumentos[0] === 'debug') return { codigo: 0, stdout: JSON.stringify(catalogo) };
    assert.equal(argumentos[0], 'exec');
    opcoes.linha(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'oi' } }));
    opcoes.linha(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 700, output_tokens: 5, cached_input_tokens: 0 } }));
    return { codigo: 0, stdout: '', stderr: '', motivo: 'concluido' };
  };
}

test('Conector prepara o catálogo antes de exec e aceita os modelos configurados por esforço', async () => {
  await comPastaVazia(async pastaDados => {
    const chamadas = [];
    const conector = criarCodex({ programa, pastaDados, executarPrograma: simularCodex(chamadas) });
    const eventos = [];
    for await (const evento of conector.responder({ modelos: { economico: 'modelo-ficticio', caprichado: 'gpt-6.2-sol' }, mensagens: [{ papel: 'usuario', texto: 'oi' }] })) eventos.push(evento);
    assert.equal(eventos.at(-1).texto, 'oi');
    assert.deepEqual(eventos.at(-1).tokens, { entrada: 700, saida: 5, cacheLeitura: 0 });
    const argumentos = chamadas.at(-1);
    assert.equal(argumentos[argumentos.indexOf('--model') + 1], 'modelo-ficticio');
    assert.ok(argumentos.includes(`model_catalog_json=${JSON.stringify(join(pastaDados, 'codex-catalogo.json'))}`));
    const salvo = JSON.parse(await readFile(join(pastaDados, 'codex-catalogo.json'), 'utf8'));
    assert.deepEqual(salvo.models.map(modelo => modelo.slug), ['gpt-6.2-sol', 'modelo-ficticio']);
  });
});

test('Programa antigo e modelo ausente bloqueiam antes de gerar; catálogo normal mantém as mesmas proteções', async () => {
  await comPastaVazia(async pastaDados => {
    for (const [versao, modelo, codigo] of [['codex-cli 0.128.0', 'gpt-6-luna', 'programa_desatualizado'], ['codex-cli 0.180.0', 'modelo-ausente', 'modelo_indisponivel']]) {
      const chamadas = [];
      const conector = criarCodex({ programa, pastaDados, executarPrograma: simularCodex(chamadas, versao) });
      const eventos = [];
      for await (const evento of conector.responder({ modelo, mensagens: [] })) eventos.push(evento);
      assert.equal(eventos[0].erro.codigo, codigo);
      assert.equal(chamadas.some(argumentos => argumentos[0] === 'exec'), false);
    }
    const chamadas = [];
    const conector = criarCodex({ programa, pastaDados, catalogoNormal: true, executarPrograma: simularCodex(chamadas) });
    for await (const evento of conector.responder({ mensagens: [] })) assert.notEqual(evento.tipo, 'erro');
    const argumentos = chamadas.at(-1);
    assert.equal(argumentos.some(argumento => /model_catalog_json/.test(argumento)), false);
    assert.ok(argumentos.includes('read-only'));
    assert.ok(argumentos.includes('approval_policy="never"'));
    assert.equal(chamadas.some(argumentos => argumentos[0] === 'debug'), false);
  });
});

test('Modelo indisponível e programa desatualizado têm erro claro sem confundir conta ou rede', () => {
  for (const texto of ["The 'modelo-ficticio' model is not supported when using Codex with a ChatGPT account", 'Model not found', 'Model unavailable']) assert.equal(classificarErro(texto).codigo, 'modelo_indisponivel');
  for (const texto of ['Please update Codex to use this model', 'This model requires a newer version', 'unexpected argument --no-subagents']) assert.equal(classificarErro(texto).codigo, 'programa_desatualizado');
  assert.equal(classificarErro('401 unauthorized').codigo, 'login_vencido');
  assert.equal(classificarErro('error sending request').codigo, 'sem_internet');
});

test('Diagnóstico original remove e-mail, chaves, códigos e controle de terminal antes do corte de 300 caracteres', () => {
  const privado = '\u001b[31mModel not available. teste@example.invalid sk-chave-ficticia Bearer segredo-ficticio code=ABC123 verification code is XYZ999 ABCD-EFGH 123456 0123456789abcdef0123456789abcdef access_token=valor-ficticio C:\\Users\\usuario-ficticio\\pasta\n' + 'Detalhe '.repeat(100);
  const resumo = resumirDiagnostico(privado);
  assert.match(resumo, /^Model not available/);
  assert.equal(resumo.length, 300);
  for (const trecho of ['example.invalid', 'chave-ficticia', 'segredo-ficticio', 'ABC123', 'XYZ999', 'ABCD-EFGH', '123456', '0123456789abcdef', 'valor-ficticio', 'usuario-ficticio', '\u001b', '\n']) assert.equal(resumo.includes(trecho), false);
});

test('Erro de exec chega ao diagnóstico separado sem expor a mensagem original na resposta comum', async () => {
  const originais = [];
  const eventos = [];
  const original = 'Model not available: teste@example.invalid code=ABC123';
  for await (const evento of respostaCli({ programa, argumentos: () => [], situacao: async () => ({ pronta: true }), opcoes: { mensagens: [], diagnostico: texto => originais.push(texto) }, interpretar: () => ({ concluido: true, erro: original }), executarPrograma: async (executavel, argumentos, opcoes) => { opcoes.linha('{}'); return { codigo: 0, stderr: '', motivo: 'concluido' }; } })) eventos.push(evento);
  assert.deepEqual(originais, [original]);
  assert.equal(eventos[0].erro.codigo, 'modelo_indisponivel');
  assert.equal(JSON.stringify(eventos).includes('example.invalid'), false);
});

test('Conferência usada pelo bat imprime diagnóstico original limitado e saneado sem geração real', async contexto => {
  const saidas = [];
  contexto.mock.method(console, 'log', texto => saidas.push(String(texto)));
  const codigoAnterior = process.exitCode;
  try {
    await conferir({ lista: [{ nome: 'IA fictícia', diagnostico: { programa, ajuda: [], obrigatorias: [] }, async situacao() { return { pronta: true, login: 'plano' }; }, async *responder(opcoes) { opcoes.diagnostico('Model not available: teste@example.invalid code=ABC123 ' + 'detalhe '.repeat(100)); yield { tipo: 'erro', erro: classificarErro('Model not available') }; } }] });
    assert.equal(process.exitCode, 1);
    const original = saidas.find(texto => texto.startsWith('Mensagem original'));
    assert.ok(original);
    assert.equal(original.split(': ').slice(1).join(': ').length, 300);
    assert.equal(original.includes('example.invalid'), false);
    assert.equal(original.includes('ABC123'), false);
  } finally { process.exitCode = codigoAnterior; }
});

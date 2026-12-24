import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { criarServidor, migrarConfiguracoes } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { erroPadrao } from '../src/erros.mjs';

const modelosDe = { claude: { economico: 'sonnet', caprichado: 'opus' }, codex: { economico: 'gpt-6-luna', caprichado: 'gpt-6.2-sol' } };
export const vinte = [
  ['Escreva uma copy curta para um post de Instagram da padaria', 'economico'], ['Crie a página de vendas completa do meu curso de inglês', 'caprichado'],
  ['Responda essa mensagem do cliente no WhatsApp: "tem horário amanhã?"', 'economico'], ['Monte uma planilha de gastos com três exemplos', 'economico'],
  ['Escreva uma função em JavaScript que valide CPF', 'caprichado'], ['Oi, tudo bem?', 'economico'], ['Corrija as vírgulas deste parágrafo: Eu fui, na feira e comprei, pão.', 'economico'],
  ['Traduza para o inglês: bom dia, equipe', 'economico'], ['Resuma este e-mail em duas linhas', 'economico'], ['Faça um roteiro completo de vídeo sobre filosofia estoica', 'caprichado'],
  ['Monte uma estratégia de lançamento para o meu produto digital', 'caprichado'], ['Compare Notion, Trello e ClickUp com critérios de preço, facilidade e integrações', 'caprichado'],
  ['Qual a capital da Austrália?', 'economico'], ['Me dê 5 ideias de nome para uma cafeteria', 'economico'], ['Mude a cor do botão para azul', 'economico'],
  ['Escreva uma proposta comercial completa para consultoria de marketing', 'caprichado'], ['Capricha: escreva um e-mail de boas-vindas', 'caprichado'],
  ['Explique o que é inflação em poucas palavras', 'economico'], ['Crie uma fórmula de PROCV para a planilha', 'economico'], ['Analise os prós e contras de abrir um MEI', 'caprichado']
];

async function preparar(acao, { opusRecusado = false } = {}) {
  return comPastaVazia(async raiz => {
    const pastaDados = join(raiz, 'dados');
    const registro = [];
    const usos = { claude: 'normal', codex: 'normal' };
    const conectores = ['claude', 'codex'].map(id => {
      const conector = Object.assign(criarSimulado({ id, nome: id === 'claude' ? 'Claude' : 'ChatGPT', texto: 'Resposta de ' + id }), { tipo: 'plano', modelosPadrao: modelosDe[id], ...(id === 'codex' ? { apelidos: ['chat gpt', 'gpt'] } : {}) });
      const responder = conector.responder;
      conector.responder = async function* (opcoes) {
        registro.push({ ia: id, modelo: opcoes.modelo, esforco: opcoes.esforco });
        if (opusRecusado && opcoes.modelo === 'opus') { yield { tipo: 'erro', erro: erroPadrao('modelo_indisponivel') }; return; }
        yield* responder.call(this, opcoes);
      };
      conector.usoAtual = () => ({ nivel: usos[id], restantePercentual: usos[id] === 'perto' ? 5 : 80, janelas: [] });
      return conector;
    });
    const sistema = await criarServidor({ porta: 0, pastaDados, conectores });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, metodo = 'GET', corpo) => { const r = await fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return { status: r.status, corpo: await r.json() }; };
      const enviar = async (pedido, extra = {}) => {
        const r = await fetch(sistema.endereco + '/api/enviar', { method: 'POST', headers, body: JSON.stringify({ pedido, modo: 'automatico', esforco: 'automatico', ...extra }) });
        if (r.status !== 200) return { status: r.status, erro: (await r.json()).erro };
        const eventos = (await r.text()).trim().split('\n').map(linha => JSON.parse(linha));
        const conversa = (await req('conversas/' + eventos[0].conversaId)).corpo;
        return { eventos, conversa, resposta: conversa.mensagens.findLast(item => item.papel === 'assistente') };
      };
      await acao({ enviar, req, registro, usos, pastaDados });
    } finally { await sistema.fechar(); }
  });
}

test('Nível automático: 20 pedidos típicos com IA, nível e modelo; texto longo com pedido simples fica no econômico', () => preparar(async ({ enviar, registro, req }) => {
  assert.equal((await req('configuracoes')).corpo.esforco, 'automatico', 'Automático é o novo padrão.');
  const tabela = [];
  for (const [pedido, esperado] of vinte) {
    const { resposta } = await enviar(pedido);
    const chamada = registro.at(-1);
    assert.equal(resposta.nivel, esperado, pedido);
    assert.equal(chamada.esforco, esperado, pedido);
    assert.equal(chamada.modelo, modelosDe[chamada.ia][esperado], pedido);
    tabela.push([pedido, chamada.ia, esperado, chamada.modelo, resposta.nivelMotivo].join(' | '));
  }
  if (process.env.IX_TABELA) console.log('TABELA-20\n' + tabela.join('\n'));
  const longo = 'Corrija só as vírgulas deste texto:\n' + 'A estratégia de marketing, da empresa envolve análise, de mercado e código. '.repeat(40);
  assert.equal((await enviar(longo)).resposta.nivel, 'economico');
}));

test('Escolha manual vence; perto do fim do limite fica no econômico ou passa para a outra IA; refazer no caprichado só uma vez', () => preparar(async ({ enviar, registro, usos }) => {
  assert.equal((await enviar('Oi, tudo bem?', { esforco: 'caprichado' })).resposta.nivel, 'caprichado');
  assert.equal(registro.at(-1).modelo, 'opus');
  const manual = await enviar('Faça um roteiro completo de vídeo', { esforco: 'economico' });
  assert.deepEqual([manual.resposta.nivel, manual.resposta.nivelMotivo], ['economico', 'escolhido por você']);
  // Claude perto do fim: o caprichado vai para o ChatGPT, com o motivo na dica.
  usos.claude = 'perto';
  const trocou = await enviar('Faça um roteiro completo de vídeo sobre café', { modo: 'ia:claude' });
  assert.deepEqual([trocou.resposta.ia, trocou.resposta.nivel], ['claude', 'economico'], 'IA escolhida à mão fica, no econômico.');
  assert.match(trocou.resposta.nivelMotivo, /perto do fim do limite/);
  const livre = await enviar('Faça um roteiro completo de vídeo sobre chá');
  assert.equal(livre.resposta.nivel, 'caprichado');
  if (livre.resposta.ia === 'codex') assert.match(livre.resposta.motivo, /Claude perto do fim do limite; ChatGPT atende o caprichado/);
  usos.codex = 'perto';
  const ambos = await enviar('Faça um roteiro completo de vídeo sobre mate');
  assert.equal(ambos.resposta.nivel, 'economico'); assert.match(ambos.resposta.nivelMotivo, /perto do fim/);
  usos.claude = 'normal'; usos.codex = 'normal';
  // Refazer no caprichado: uma chamada a mais, na mesma IA, e só uma vez.
  const simples = await enviar('Qual a capital da Austrália?');
  const antes = registro.length;
  const refeita = await enviar('', { conversaId: simples.conversa.id, refazerRespostaId: simples.resposta.id, modo: 'ia:' + simples.resposta.ia, esforco: 'caprichado' });
  assert.equal(registro.length, antes + 1);
  assert.deepEqual([refeita.resposta.ia, refeita.resposta.nivel, refeita.resposta.refaz], [simples.resposta.ia, 'caprichado', simples.resposta.id]);
  const deNovo = await enviar('', { conversaId: simples.conversa.id, refazerRespostaId: simples.resposta.id, modo: 'ia:' + simples.resposta.ia, esforco: 'caprichado' });
  assert.equal(deNovo.status, 400); assert.equal(registro.length, antes + 1);
}));

test('Opus recusado antes de responder: mesmo pedido no sonnet com esforço alto, avisado na dica e sem erro na tela', () => preparar(async ({ enviar, registro }) => {
  const { resposta, eventos } = await enviar('Faça um roteiro completo de vídeo', { modo: 'ia:claude' });
  assert.deepEqual(registro.map(item => [item.modelo, item.esforco]), [['opus', 'caprichado'], ['sonnet', 'caprichado']]);
  assert.equal(resposta.texto, 'Resposta de claude'); assert.equal(resposta.nivel, 'caprichado');
  assert.match(resposta.nivelMotivo, /opus indisponível, sonnet com esforço alto/);
  assert.ok(!eventos.some(evento => evento.tipo === 'erro'));
}, { opusRecusado: true }));

test('Migração: padrão Econômico vira Automático, modelo antigo vira um por nível, digitado à mão é mantido, e só uma vez', () => {
  const lista = [{ id: 'claude', modelosPadrao: modelosDe.claude }, { id: 'codex', modelosPadrao: modelosDe.codex }, { id: 'local' }];
  const migrada = migrarConfiguracoes({ historico: 6, esforco: 'economico', modelos: { claude: 'sonnet', codex: { economico: 'gpt-6-luna', caprichado: 'gpt-6.2-sol' }, local: 'llama' } }, lista);
  assert.equal(migrada.esforco, 'automatico'); assert.equal(migrada.versaoNivel, 1); assert.equal(migrada.historico, 6);
  assert.deepEqual(migrada.modelos, { claude: modelosDe.claude, codex: modelosDe.codex, local: 'llama' });
  assert.deepEqual(migrarConfiguracoes({ esforco: 'caprichado', modelos: { claude: 'claude-sonnet-x' } }, lista).modelos.claude, 'claude-sonnet-x');
  assert.equal(migrarConfiguracoes({ esforco: 'caprichado', modelos: {} }, lista).esforco, 'caprichado');
  assert.equal(migrarConfiguracoes({ esforco: 'economico', versaoNivel: 1 }, lista), null, 'Depois de migrada, Econômico escolhido por ele fica.');
});

test('Aprende com as correções sem guardar o texto: sugestão após 3 iguais, uma vez; só muda com o clique e dá para desfazer', () => preparar(async ({ enviar, req, pastaDados }) => {
  const sugestoes = [];
  for (const assunto of ['café', 'chá', 'mate', 'suco']) {
    const primeira = await enviar('Faça um roteiro completo de vídeo sobre ' + assunto, { modo: 'ia:claude' });
    const refeita = await enviar('', { conversaId: primeira.conversa.id, refazerRespostaId: primeira.resposta.id, modo: 'ia:codex' });
    sugestoes.push(refeita.eventos.find(evento => evento.tipo === 'sugestao') ?? null);
  }
  assert.deepEqual(sugestoes.map(item => Boolean(item)), [false, false, true, false], 'Oferece uma vez, na terceira correção igual.');
  assert.equal(sugestoes[2].texto, 'Usar o ChatGPT para roteiro completo?');
  const gravado = await readFile(join(pastaDados, 'correcoes.json'), 'utf8');
  assert.ok(!/café|chá|mate|suco|roteiro completo de vídeo/.test(gravado), 'Sem o texto do pedido.');
  assert.equal((await enviar('Faça um roteiro completo sobre pão')).resposta.ia, 'claude', 'Sem o clique, nada muda.');
  await req('niveis/aprender', 'POST', { tipo: sugestoes[2].tipoPedido, ia: sugestoes[2].ia, nivel: sugestoes[2].nivel });
  const aprendida = await enviar('Faça um roteiro completo sobre queijo');
  assert.equal(aprendida.resposta.ia, 'codex'); assert.equal(aprendida.resposta.motivo, 'você preferiu o ChatGPT para roteiro completo');
  assert.equal((await req('niveis')).corpo.aprendidas.length, 1);
  await req('niveis/desfazer', 'POST', { tipo: 'roteiro completo' });
  assert.equal((await enviar('Faça um roteiro completo sobre vinho')).resposta.ia, 'claude');
}));

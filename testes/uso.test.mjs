import test from 'node:test';
import assert from 'node:assert/strict';
import { apresentarUso, criarCacheUso, livreDe, nivelUso, nomeJanela, normalizarLimites, usoNaoInformado } from '../src/uso.mjs';
import { interpretarUsoCodex } from '../src/conectores/codex.mjs';
import { interpretarEventoClaude, interpretarLimiteEventoClaude, interpretarUsoClaude, lerUsoClaude } from '../src/conectores/claude.mjs';
import { janelaDestacada, linhasUso, textoQuando } from '../publico/uso-texto.mjs';

const agora = new Date(2026, 11, 24, 12, 0).getTime();
const emHoras = horas => new Date(agora + horas * 3_600_000);
const claude = (cinco, semana, extra = {}) => ({ rate_limits_available: true, rate_limits: { five_hour: cinco, seven_day: semana }, ...extra });
const codex = (primario, secundario) => ({ rateLimits: { primary: primario, secondary: secundario } });
const janelaCodex = (usado, minutos, data) => ({ usedPercent: usado, windowDurationMins: minutos, resetsAt: Math.floor(data.getTime() / 1000) });
const janelaClaude = (usado, data) => ({ utilization: usado, resets_at: data?.toISOString() ?? null });

test('Claude: get_usage com dois limites vira livre arredondado para baixo, nomes pela duração', () => {
  const uso = apresentarUso(interpretarUsoClaude(claude(janelaClaude(37.6, emHoras(2.5)), janelaClaude(41, emHoras(80)))), agora);
  assert.deepEqual(uso.janelas.map(janela => [janela.nome, janela.livre]), [['5 horas', 62], ['Semana', 59]]);
  assert.equal(uso.restantePercentual, 59);
  assert.equal(uso.apertada, 10_080);
  assert.equal(uso.nivel, 'normal');
});

test('Claude: um limite só, nulos, indisponível e formato inesperado viram "não informado", nunca zero', () => {
  const um = apresentarUso(interpretarUsoClaude(claude(janelaClaude(30, emHoras(1)), null)), agora);
  assert.deepEqual(um.janelas.map(janela => janela.estado), ['informado', 'não informado']);
  assert.equal(um.restantePercentual, 70);
  for (const bruto of [null, {}, claude(null, null), claude({ utilization: null, resets_at: null }, { utilization: null }), { rate_limits_available: false, rate_limits: null }, { rate_limits_available: false, rate_limits: { five_hour: janelaClaude(10) } }, { rate_limits: 'mudou' }, claude({ utilization: '30' }, { utilization: 140 }), claude({ utilization: 30, resets_at: 'amanhã' })]) {
    const uso = apresentarUso(interpretarUsoClaude(bruto), agora);
    assert.equal(uso.restantePercentual, null, JSON.stringify(bruto));
    assert.equal(uso.nivel, 'desconhecido');
    assert.ok(uso.janelas.every(janela => janela.livre === null));
  }
  const semVolta = apresentarUso(interpretarUsoClaude(claude(janelaClaude(10, null), null)), agora);
  assert.equal(linhasUso('Claude', semVolta, agora)[1], '5 horas: 90% livre');
});

test('Claude: leitura usa initialize e get_usage com skip_behaviors, nunca mensagem de usuário, e encerra ao receber', async () => {
  const escritas = [];
  let argumentos;
  const executarPrograma = async (programa, lista, opcoes) => {
    argumentos = lista;
    const stdin = { write: texto => { escritas.push(JSON.parse(texto)); const pedido = escritas.at(-1); queueMicrotask(() => { const resposta = pedido.request_id === 'u1' ? { subtype: 'success', request_id: 'u1', response: {} } : { subtype: 'success', request_id: 'u2', response: claude(janelaClaude(20, emHoras(1)), janelaClaude(5, emHoras(50))) }; if (opcoes.linha(JSON.stringify({ type: 'control_response', response: resposta })) === 'concluido') concluir(); }); } };
    let concluir;
    const fim = new Promise(resolver => { concluir = resolver; });
    opcoes.iniciar(stdin);
    await fim;
    return { motivo: 'concluido' };
  };
  const uso = apresentarUso(await lerUsoClaude({ programa: {}, pasta: '.', executarPrograma }), agora);
  assert.deepEqual(escritas.map(item => [item.type, item.request.subtype, item.request.skip_behaviors]), [['control_request', 'initialize', undefined], ['control_request', 'get_usage', true]]);
  assert.ok(!escritas.some(item => item.type === 'user'));
  assert.ok(argumentos.includes('--tools') && argumentos.includes('--safe-mode') && argumentos.includes('--no-session-persistence') && !argumentos.some(item => /dangerously|skip-permissions/.test(item)));
  assert.equal(uso.restantePercentual, 80);
});

test('Claude: demora ou erro na consulta viram "não informado", sem erro', async () => {
  const demorado = await lerUsoClaude({ programa: {}, pasta: '.', tempoMs: 50, executarPrograma: async (programa, lista, opcoes) => { opcoes.iniciar({ write() {} }); return { motivo: 'tempo_esgotado' }; } });
  assert.equal(apresentarUso(demorado, agora).restantePercentual, null);
  const recusado = await lerUsoClaude({ programa: {}, pasta: '.', executarPrograma: async (programa, lista, opcoes) => { opcoes.iniciar({ write() {} }); opcoes.linha('lixo'); opcoes.linha(JSON.stringify({ type: 'control_response', response: { subtype: 'error', request_id: 'u1' } })); return { motivo: 'concluido' }; } });
  assert.equal(apresentarUso(recusado, agora).estado, 'não informado');
});

test('Evento parcial do Claude (escala 0 a 1) atualiza só a sua janela, sem apagar a outra', () => {
  const cache = criarCacheUso(async () => null, () => agora);
  cache.guardar(interpretarUsoClaude(claude(janelaClaude(30, emHoras(2)), janelaClaude(40, emHoras(60)))));
  const evento = interpretarEventoClaude({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed_warning', rateLimitType: 'five_hour', utilization: 0.62, resetsAt: Math.floor(emHoras(2).getTime() / 1000) } });
  cache.guardar(evento.uso);
  assert.deepEqual(cache.ver().janelas.map(janela => janela.livre), [38, 60]);
  assert.equal(interpretarLimiteEventoClaude({ rateLimitType: 'five_hour', status: 'allowed' }), null);
  assert.equal(interpretarLimiteEventoClaude({ rateLimitType: 'seven_day_opus', utilization: 0.5 }), null);
  assert.equal(interpretarLimiteEventoClaude({ rateLimitType: 'five_hour', utilization: 62 }), null);
  assert.equal(interpretarEventoClaude({ type: 'rate_limit_event', rate_limit_info: { rateLimitType: 'seven_day' } }), null);
  cache.guardar(null);
  assert.deepEqual(cache.ver().janelas.map(janela => janela.livre), [38, 60]);
});

test('Mesma entrada nas duas IAs gera leitura e textos idênticos, fora o nome', () => {
  const daClaude = apresentarUso(interpretarUsoClaude(claude(janelaClaude(38, emHoras(2.5)), janelaClaude(41, emHoras(83)))), agora);
  const doCodex = apresentarUso(interpretarUsoCodex(codex(janelaCodex(38, 300, emHoras(2.5)), janelaCodex(41, 10_080, emHoras(83)))), agora);
  const semLeitura = uso => ({ ...uso, lidoEm: null, limites: uso.limites.map(({ lidoEm, ...limite }) => limite) });
  assert.deepEqual(semLeitura(daClaude), semLeitura(doCodex));
  assert.deepEqual(linhasUso('IA', daClaude, agora), linhasUso('IA', doCodex, agora));
  assert.deepEqual(linhasUso('Claude', daClaude, agora), ['Claude', '5 horas: 62% livre, volta às 14:30', 'Semana: 59% livre, volta domingo às 23:00']);
});

test('Níveis em 20, 19, 10, 9 e 0% e o destaque só na janela apertada', () => {
  assert.deepEqual([20, 19, 10, 9, 0, null].map(nivelUso), ['normal', 'atencao', 'atencao', 'perto', 'esgotado', 'desconhecido']);
  assert.deepEqual([80, 81, 90, 91, 100, 80.4, 99.5].map(livreDe), [20, 19, 10, 9, 0, 19, 0]);
  const esgotado = apresentarUso(interpretarUsoCodex(codex(janelaCodex(100, 300, emHoras(2.5)), janelaCodex(48, 10_080, emHoras(90)))), agora);
  assert.equal(esgotado.nivel, 'esgotado');
  assert.equal(janelaDestacada(esgotado), 300);
  assert.equal(linhasUso('ChatGPT', esgotado, agora)[1], '5 horas: 0% livre, volta às 14:30 (esgotado)');
  const perto = apresentarUso(interpretarUsoCodex(codex(janelaCodex(91, 300, emHoras(1)), null)), agora);
  assert.match(linhasUso('ChatGPT', perto, agora)[1], /9% livre.*\(perto do fim\)$/);
  assert.equal(janelaDestacada(apresentarUso(interpretarUsoCodex(codex(janelaCodex(10, 300, emHoras(1)), null)), agora)), null);
});

test('A janela mais apertada troca quando a outra fica com menos livre', () => {
  const antes = apresentarUso(interpretarUsoCodex(codex(janelaCodex(70, 300, emHoras(1)), janelaCodex(40, 10_080, emHoras(50)))), agora);
  const depois = apresentarUso(interpretarUsoCodex(codex(janelaCodex(20, 300, emHoras(1)), janelaCodex(40, 10_080, emHoras(50)))), agora);
  assert.equal(antes.apertada, 300); assert.equal(antes.restantePercentual, 30);
  assert.equal(depois.apertada, 10_080); assert.equal(depois.restantePercentual, 60);
});

test('Volta: hoje só a hora, até 6 dias o dia da semana, depois a data; vira o dia à meia-noite', () => {
  const noite = new Date(2026, 11, 24, 23, 50);
  assert.equal(textoQuando(new Date(2026, 11, 24, 23, 59).toISOString(), noite), 'às 23:59');
  assert.equal(textoQuando(new Date(2026, 11, 25, 0, 10).toISOString(), noite), 'sexta às 00:10');
  assert.equal(textoQuando(new Date(2026, 11, 30, 9, 0).toISOString(), noite), 'quarta às 09:00');
  assert.equal(textoQuando(new Date(2026, 11, 31, 9, 0).toISOString(), noite), 'em 31/12 às 09:00');
  assert.equal(textoQuando(null, noite), null);
});

test('Nomes das janelas saem da duração, não do programa', () => {
  assert.deepEqual([300, 10_080, 1440, 43_200, 60, 90].map(nomeJanela), ['5 horas', 'Semana', '24 horas', '30 dias', '1 hora', '90 minutos']);
  const outra = apresentarUso(normalizarLimites([{ usadoPercentual: 10, janelaMinutos: 1440, renovaEm: emHoras(5).toISOString() }]), agora);
  assert.deepEqual(outra.janelas.map(janela => janela.nome), ['5 horas', '24 horas', 'Semana']);
});

test('Leitura vencida pede atualização, sem estimar a nova cota', () => {
  const uso = interpretarUsoCodex(codex(janelaCodex(30, 300, emHoras(1)), null));
  const expirado = apresentarUso(uso, emHoras(1).getTime() + 10_000);
  assert.equal(expirado.estado, 'atualize para ver');
  assert.equal(expirado.restantePercentual, null);
  assert.equal(linhasUso('ChatGPT', expirado, agora)[1], '5 horas: atualize para ver');
  assert.equal(apresentarUso(usoNaoInformado()).restantePercentual, null);
});

test('Cache compartilha chamadas simultâneas, devolve o mesmo uso e limita a uma leitura por minuto', async () => {
  let relogio = 100_000;
  let chamadas = 0;
  const cache = criarCacheUso(async () => { chamadas++; return interpretarUsoCodex(codex(janelaCodex(30, 300, new Date(relogio + 3_600_000)), null)); }, () => relogio);
  const leituras = await Promise.all([cache.ler(), cache.ler(), cache.ler()]);
  assert.equal(chamadas, 1);
  assert.ok(leituras.every(leitura => leitura.restantePercentual === 70));
  relogio += 59_999;
  await cache.ler();
  assert.equal(chamadas, 1);
  relogio++;
  await cache.ler();
  assert.equal(chamadas, 2);
});

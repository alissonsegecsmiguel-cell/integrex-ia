import test from 'node:test';
import assert from 'node:assert/strict';
import { apresentarUso, criarCacheUso, usoNaoInformado } from '../src/uso.mjs';
import { interpretarUsoCodex } from '../src/conectores/codex.mjs';
import { interpretarUsoClaude } from '../src/conectores/claude.mjs';

const renovacao = Date.now() + 3_600_000;
const principal = { usedPercent: 30, windowDurationMins: 300, resetsAt: Math.floor(renovacao / 1000) };
const secundario = { usedPercent: 85, windowDurationMins: 10_080, resetsAt: Math.floor((renovacao + 3_600_000) / 1000) };

test('Uso com dois limites mostra o mais apertado e preserva os dois detalhes', () => {
  const uso = interpretarUsoCodex({ rateLimits: { primary: principal, secondary: secundario } });
  assert.equal(uso.limites.length, 2);
  assert.equal(apresentarUso(uso).restantePercentual, 15);
  assert.ok(uso.limites.every(limite => limite.lidoEm && limite.renovaEm && limite.janelaMinutos));
});

test('Uso com um limite, sem informação e formato inesperado nunca inventa zero ou cem', () => {
  assert.equal(apresentarUso(interpretarUsoCodex({ rateLimits: { primary: principal, secondary: null } })).restantePercentual, 70);
  for (const bruto of [null, {}, { rateLimits: 'mudou' }, { rateLimits: { primary: {} } }, { rateLimits: { primary: { ...principal, usedPercent: '30' } } }]) {
    assert.equal(apresentarUso(interpretarUsoCodex(bruto)).restantePercentual, null);
  }
  assert.equal(interpretarUsoClaude({ result: 'Unknown skill: usage' }).estado, 'não informado');
  assert.equal(apresentarUso(usoNaoInformado()).restantePercentual, null);
});

test('Leitura vencida pede atualização, sem estimar a nova cota', () => {
  const uso = interpretarUsoCodex({ rateLimits: { primary: principal } });
  const expirado = apresentarUso(uso, renovacao + 10_000);
  assert.equal(expirado.estado, 'atualize para ver');
  assert.equal(expirado.restantePercentual, null);
});

test('Cache compartilha chamadas simultâneas e limita a uma leitura por minuto, sem temporizador repetido', async () => {
  let agora = 100_000;
  let chamadas = 0;
  const cache = criarCacheUso(async () => { chamadas++; return interpretarUsoCodex({ rateLimits: { primary: principal } }); }, () => agora);
  await Promise.all([cache.ler(), cache.ler(), cache.ler()]);
  assert.equal(chamadas, 1);
  agora += 59_999;
  await cache.ler();
  assert.equal(chamadas, 1);
  agora++;
  await cache.ler();
  assert.equal(chamadas, 2);
});

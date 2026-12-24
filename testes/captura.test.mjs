import test from 'node:test';
import assert from 'node:assert/strict';
import { medirEnvio } from '../scripts/medir-envio.mjs';
import { LIMITE_TOM } from '../src/tom.mjs';

// Tom de voz no tamanho máximo (1.500 caracteres), para o pior caso.
const tomMaximo = ('Fale de forma próxima e sincera, com frases curtas e exemplos do dia a dia. ').repeat(30).trim().slice(0, LIMITE_TOM);

test('Captura local: diga oi envia até 6.000 caracteres por CLI, mesmo com tom de voz de 1.500, sem gastar resposta ou usar o login', async contexto => {
  assert.equal(tomMaximo.length, LIMITE_TOM);
  const semTom = await medirEnvio();
  const comTom = await medirEnvio({ tom: tomMaximo });
  for (const [indice, resultado] of comTom.entries()) {
    if (resultado.estado === 'não testado') { contexto.diagnostic(`${resultado.id}: programa ausente, captura não testada.`); continue; }
    assert.equal(resultado.estado, 'medido', JSON.stringify(resultado));
    assert.ok(resultado.caracteres <= 6000, JSON.stringify(resultado));
    assert.ok(!resultado.nomesFerramentas.some(nome => /shell|exec|web|spawn|agent|code_mode|apply_patch|image|sleep/i.test(nome)));
    if (resultado.id === 'claude') assert.equal(resultado.ferramentas, 0);
    if (resultado.id === 'codex') { assert.equal(resultado.catalogoAjustado, true); assert.equal(resultado.ferramentas, 0); assert.equal(resultado.modeloEnviado, resultado.modelo); }
    const base = semTom[indice];
    const acrescimo = base?.estado === 'medido' ? resultado.caracteres - base.caracteres : null;
    contexto.diagnostic(`${resultado.id}${resultado.modelo ? ' / ' + resultado.modelo : ''}: ${base?.caracteres ?? '?'} caracteres sem tom, ${resultado.caracteres} com tom de ${tomMaximo.length} (+${acrescimo}, cerca de ${acrescimo === null ? '?' : Math.round(acrescimo / 4)} tokens).`);
  }
  if (comTom.every(resultado => resultado.estado === 'não testado')) contexto.skip('Programas oficiais não instalados. Nenhuma chamada externa realizada.');
});

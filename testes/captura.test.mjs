import test from 'node:test';
import assert from 'node:assert/strict';
import { medirEnvio } from '../scripts/medir-envio.mjs';

test('Captura local: diga oi envia até 6.000 caracteres por CLI, sem gastar resposta ou usar o login', async contexto => {
  const resultados = await medirEnvio();
  for (const resultado of resultados) {
    if (resultado.estado === 'não testado') { contexto.diagnostic(`${resultado.id}: programa ausente, captura não testada.`); continue; }
    assert.equal(resultado.estado, 'medido', JSON.stringify(resultado));
    assert.ok(resultado.caracteres <= 6000, JSON.stringify(resultado));
    assert.ok(!resultado.nomesFerramentas.some(nome => /shell|exec|web|spawn|agent|code_mode|apply_patch|image|sleep/i.test(nome)));
    if (resultado.id === 'claude') assert.equal(resultado.ferramentas, 0);
    if (resultado.id === 'codex') { assert.equal(resultado.catalogoAjustado, true); assert.equal(resultado.ferramentas, 0); assert.equal(resultado.modeloEnviado, resultado.modelo); }
    contexto.diagnostic(`${resultado.id}${resultado.modelo ? ' / ' + resultado.modelo : ''}: ${resultado.caracteres} caracteres no corpo HTTP.`);
  }
  if (resultados.every(resultado => resultado.estado === 'não testado')) contexto.skip('Programas oficiais não instalados. Nenhuma chamada externa realizada.');
});

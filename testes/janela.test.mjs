import test from 'node:test';
import assert from 'node:assert/strict';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const esperar = ms => new Promise(concluir => setTimeout(concluir, ms));

async function preparar(acao, opcoes = {}) {
  return comPastaVazia(async pasta => {
    let encerrado = 0;
    const sistema = await criarServidor({ porta: 0, pastaDados: pasta, conectores: [criarSimulado({ id: 'lenta', esperaMs: opcoes.esperaMs ?? 0 })], encerrarSemJanela: opcoes.prazo, aoEncerrar: async () => { encerrado++; } });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const cabecalhos = { origin: sistema.endereco, 'x-ix-sessao': codigo, 'content-type': 'application/json' };
      const abrirJanela = async () => {
        const controlador = new AbortController();
        const resposta = await fetch(sistema.endereco + '/api/presenca', { headers: cabecalhos, signal: controlador.signal });
        assert.equal(resposta.status, 200);
        const leitor = resposta.body.getReader();
        assert.match(new TextDecoder().decode((await leitor.read()).value), /conectado/);
        return () => { controlador.abort(); return esperar(50); };
      };
      const janelas = async () => (await (await fetch(sistema.endereco + '/api/identidade')).json()).janelas;
      await acao({ sistema, cabecalhos, abrirJanela, janelas, encerrado: () => encerrado });
    } finally { await sistema.fechar(); }
  });
}

test('Sem janela aberta, o servidor aberto pelo ícone encerra depois do prazo, uma vez só', () => preparar(async ({ encerrado }) => {
  assert.equal(encerrado(), 0);
  await esperar(350);
  assert.equal(encerrado(), 1);
  await esperar(300);
  assert.equal(encerrado(), 1);
}, { prazo: 200 }));

test('Janela aberta mantém o servidor; ao fechar a última, conta o prazo; duas janelas contam como duas', () => preparar(async ({ abrirJanela, janelas, encerrado }) => {
  const fecharPrimeira = await abrirJanela();
  const fecharSegunda = await abrirJanela();
  assert.equal(await janelas(), 2);
  await esperar(350);
  assert.equal(encerrado(), 0);
  await fecharPrimeira();
  assert.equal(await janelas(), 1);
  await esperar(350);
  assert.equal(encerrado(), 0, 'Ainda há uma janela aberta.');
  await fecharSegunda();
  assert.equal(await janelas(), 0);
  await esperar(350);
  assert.equal(encerrado(), 1);
}, { prazo: 200 }));

test('Nunca encerra durante uma resposta: o prazo recomeça quando o pedido termina', () => preparar(async ({ sistema, cabecalhos, abrirJanela, encerrado }) => {
  const fechar = await abrirJanela();
  const envio = fetch(sistema.endereco + '/api/enviar', { method: 'POST', headers: cabecalhos, body: JSON.stringify({ pedido: 'teste' }) }).then(resposta => resposta.text());
  await esperar(100);
  await fechar();
  await esperar(400);
  assert.equal(encerrado(), 0, 'Pedido em andamento.');
  await envio;
  await esperar(350);
  assert.equal(encerrado(), 1);
}, { prazo: 200, esperaMs: 700 }));

test('Presença exige o código de sessão; sem a opção, o servidor nunca encerra sozinho', () => preparar(async ({ sistema, encerrado }) => {
  assert.equal((await fetch(sistema.endereco + '/api/presenca')).status, 403);
  await esperar(300);
  assert.equal(encerrado(), 0);
}));

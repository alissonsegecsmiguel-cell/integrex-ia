import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { escolherConector, validarRegras } from '../src/regras.mjs';
import { montarContexto, montarEntrada } from '../src/contexto.mjs';

const conectores = [{ id: 'claude' }, { id: 'codex' }, { id: 'terceira-ia' }];
const regras = JSON.parse(await readFile(new URL('../exemplos/regras.json', import.meta.url), 'utf8'));
for (const [pedido, id] of [
  ['Escreva a copy da página de vendas', 'claude'], ['Revise este e-mail de lançamento', 'claude'], ['Crie um roteiro para o YouTube', 'claude'], ['Analise este depoimento', 'claude'],
  ['Corrija o CSS desta página', 'codex'], ['Deu erro no npm install', 'codex'], ['Crie uma função em JavaScript', 'codex'], ['Por que o commit falhou?', 'codex'], ['Qual é a capital da Austrália?', 'claude']
]) test(`Escolha: ${pedido}`, () => assert.equal(escolherConector(pedido, regras, conectores).id, id));

test('Regras ignoram acentos e caixa, respeitam expressões inteiras, somam peso e desempatam pelo padrão', () => {
  assert.equal(escolherConector('FUNCAO JAVASCRIPT', regras, conectores).id, 'codex');
  assert.equal(escolherConector('javascriptado copywriter', regras, conectores).motivo, 'Nenhuma regra encontrada; IA padrão.');
  const empate = [{ nome: 'Uma', ia: 'codex', peso: 1, palavras: ['abc'] }, { nome: 'Outra', ia: 'terceira-ia', peso: 1, palavras: ['abc'] }];
  assert.equal(escolherConector('abc', empate, conectores).id, 'claude');
  assert.equal(escolherConector('abc abc', empate.slice(0, 1), conectores).pontos, 1);
  assert.throws(() => validarRegras([{ nome: 'Falha', ia: '../arquivo', peso: 1, palavras: ['x'] }], conectores));
});

test('Sem regra ou com empate, continua na última IA, mesmo fora das regras empatadas', () => {
  const empate = [{ nome: 'Uma', ia: 'claude', peso: 1, palavras: ['ajuste'] }, { nome: 'Outra', ia: 'codex', peso: 1, palavras: ['ajuste'] }];
  for (const ultimaIa of ['claude', 'codex', 'terceira-ia']) {
    for (const [pedido, configuradas] of [['agora muda isso', regras], ['ajuste', empate]]) {
      const escolha = escolherConector(pedido, configuradas, conectores, ultimaIa);
      assert.equal(escolha.id, ultimaIa);
      assert.equal(escolha.motivo, 'continuando a conversa');
    }
  }
  assert.equal(escolherConector('quero fazer isso', regras, conectores).id, 'claude');
  assert.equal(escolherConector('ajuste', empate, conectores).id, 'claude');
  assert.throws(() => escolherConector('quero fazer isso', regras, conectores, 'ia-removida'), /IA anterior inválida/);
  assert.throws(() => escolherConector('ajuste', empate, conectores, 'ia-removida'), /IA anterior inválida/);
});

test('Regra vencedora troca a IA anterior sem depender do nome do conector', () => {
  assert.equal(escolherConector('escreva a copy da página', regras, conectores, 'codex').id, 'claude');
  assert.equal(escolherConector('escreva a copy da página', regras, conectores, 'ia-removida').id, 'claude');
  assert.equal(escolherConector('crie um código', regras, conectores, 'claude').id, 'codex');
  const terceira = [{ nome: 'Exemplo', ia: 'terceira-ia', palavras: ['teste'], peso: 1 }];
  assert.equal(escolherConector('teste', terceira, conectores, 'codex').id, 'terceira-ia');
});

test('Contexto guarda só mensagens finais úteis; corta por mensagem inteira, sem cortar o pedido', () => {
  const mensagens = [
    { papel: 'usuario', texto: 'antiga' }, { papel: 'assistente', texto: 'descartada', descartada: true },
    { papel: 'assistente', texto: 'crítica', etapa: 'revisao' }, { papel: 'raciocinio', texto: 'privado' },
    { papel: 'assistente', texto: 'parcial', final: false }, { papel: 'assistente', texto: 'ç'.repeat(8000), raciocinio: 'não enviar' },
    { papel: 'usuario', texto: 'a'.repeat(8000) }
  ];
  const pedido = 'ação "aspas" & 100%\n'.padEnd(50_000, 'á');
  const contexto = montarContexto({ mensagens, pedido });
  assert.equal(contexto.cortado, true);
  assert.equal(contexto.mensagens.length, 2);
  assert.equal(contexto.caracteresHistorico, 8000);
  assert.equal(contexto.mensagens.at(-1).texto, pedido);
  assert.ok(!montarEntrada('', contexto.mensagens).includes('privado'));
  assert.equal(montarContexto({ mensagens, pedido, semHistorico: true }).mensagens.length, 1);
  assert.throws(() => montarContexto({ pedido: 'a'.repeat(50_001) }));
});

test('Contexto usa no máximo as últimas seis mensagens e deixa de fora uma mensagem grande inteira', () => {
  const mensagens = Array.from({ length: 10 }, (_, indice) => ({ papel: 'usuario', texto: String(indice) }));
  assert.equal(montarContexto({ mensagens, pedido: 'novo' }).mensagens[0].texto, '4');
  assert.equal(montarContexto({ mensagens, pedido: 'novo', quantidade: 0 }).mensagens.length, 1);
  assert.equal(montarContexto({ mensagens: [{ papel: 'assistente', texto: 'a'.repeat(12_001) }], pedido: 'novo' }).mensagens.length, 1);
});

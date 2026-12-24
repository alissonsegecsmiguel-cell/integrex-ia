import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { erroPadrao } from '../erros.mjs';
import { usoNaoInformado } from '../uso.mjs';

const paginaSimulada = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Simulado</title></head><body><p>Página simulada.</p></body></html>\n';
const planoSimulado = ['## Diagnóstico', 'Página simples.', '## O que fazer', 'Criar index.html.'].join('\n');
const relatoSimulado = ['**O que ficou pronto**', 'Página criada.', '', '**O que ficou para trás**', 'Nada.', '', '**O que você precisa decidir**', 'Nada.', '', '**O que testar**', '1. Abrir a página.'].join('\n');

export function criarSimulado({ id = 'terceira-ia', nome = 'IA de exemplo', erro, texto = 'Resposta simulada.', esperaMs = 0, trabalho, registro } = {}) {
  return {
    id, nome, tipo: 'local', cobranca: 'Sem custo',
    async situacao() { return { pronta: true }; },
    async *responder(opcoes) {
      const { sinal } = opcoes;
      registro?.push(opcoes);
      if (esperaMs) await new Promise(concluir => { const timer = setTimeout(concluir, esperaMs); sinal?.addEventListener('abort', () => { clearTimeout(timer); concluir(); }, { once: true }); });
      if (sinal?.aborted) { yield { tipo: 'erro', erro: erroPadrao('cancelado') }; return; }
      if (erro) { yield { tipo: 'erro', erro: erroPadrao(erro) }; return; }
      yield { tipo: 'texto', texto };
      yield { tipo: 'final', texto, tokens: null };
    },
    // Papel de trabalho simulado: executar grava uma página na pasta do projeto; planejar e conferir só respondem.
    async trabalhar(opcoes) {
      if (trabalho) return trabalho(opcoes);
      if (esperaMs) await new Promise(concluir => { const timer = setTimeout(concluir, esperaMs); opcoes.sinal?.addEventListener('abort', () => { clearTimeout(timer); concluir(); }, { once: true }); });
      if (opcoes.sinal?.aborted) return { erro: erroPadrao('cancelado') };
      if (erro) return { erro: erroPadrao(erro) };
      const tokens = { entrada: 100, saida: 20 };
      if (opcoes.papel === 'planejar') return { texto: planoSimulado, tokens };
      if (opcoes.papel === 'conferir') return { texto: 'APROVADO', tokens };
      await writeFile(join(opcoes.pasta, 'index.html'), paginaSimulada);
      return { texto: relatoSimulado, tokens };
    },
    async uso() { return usoNaoInformado(); },
    usoAtual() { return usoNaoInformado(); }
  };
}

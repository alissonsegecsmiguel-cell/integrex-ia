import { erroPadrao } from '../erros.mjs';
import { usoNaoInformado } from '../uso.mjs';

export function criarSimulado({ id = 'terceira-ia', nome = 'IA de exemplo', erro, texto = 'Resposta simulada.', esperaMs = 0 } = {}) {
  return {
    id, nome, tipo: 'local', cobranca: 'Sem custo',
    async situacao() { return { pronta: true }; },
    async *responder({ sinal }) {
      if (esperaMs) await new Promise(concluir => { const timer = setTimeout(concluir, esperaMs); sinal?.addEventListener('abort', () => { clearTimeout(timer); concluir(); }, { once: true }); });
      if (sinal?.aborted) { yield { tipo: 'erro', erro: erroPadrao('cancelado') }; return; }
      if (erro) { yield { tipo: 'erro', erro: erroPadrao(erro) }; return; }
      yield { tipo: 'texto', texto };
      yield { tipo: 'final', texto, tokens: null };
    },
    async uso() { return usoNaoInformado(); },
    usoAtual() { return usoNaoInformado(); }
  };
}

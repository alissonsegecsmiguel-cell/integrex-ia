import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar, localizarPrograma, encerrarProcessos } from '../src/processos.mjs';
import { conectores } from '../src/conectores/lista.mjs';

export async function conferir() {
  console.log('INTEGREX.IA — conferência dos programas');
  console.log(`Node.js: ${process.version} | ${process.execPath}`);
  const git = localizarPrograma('git');
  const versaoGit = await executar(git, ['--version'], { tempoMs: 10_000 });
  console.log(`Git: ${git ? versaoGit.stdout.trim() : 'programa não encontrado'} | ${git?.comando ?? 'instale o Git'}`);
  try {
    for (const conector of conectores) {
      const diagnostico = conector.diagnostico;
      const programa = diagnostico.programa;
      const versao = await executar(programa, ['--version'], { tempoMs: 10_000 });
      console.log(`${conector.nome}: ${programa ? versao.stdout.trim() : 'programa não encontrado'} | ${programa ? [programa.comando, ...programa.prefixo].join(' ') : 'instale o programa oficial'}`);
      const status = await conector.situacao();
      console.log(`Login: ${status.login}`);
      const ajuda = await executar(programa, diagnostico.ajuda, { tempoMs: 10_000 });
      const compativel = diagnostico.obrigatorias.every(opcao => ajuda.stdout.includes(opcao));
      console.log(`Opções de segurança: ${compativel ? 'presentes' : 'não confirmadas; programa bloqueado'}`);
      if (!status.pronta || !compativel) {
        console.log('Resposta real: não testado. Confira a instalação e entre com o seu plano no programa oficial.');
        process.exitCode = 1;
        continue;
      }
      let final;
      let erro;
      let tokens;
      for await (const evento of conector.responder({ mensagens: [{ papel: 'usuario', texto: 'Responda apenas: oi' }], esforco: 'economico', sinal: AbortSignal.timeout(90_000), tempoMs: 90_000 })) {
        if (evento.tipo === 'final') final = evento;
        if (evento.tipo === 'erro') erro = evento.erro;
        if (evento.tokens) tokens = evento.tokens;
      }
      const valido = final && /^oi[.!]?$/i.test(final.texto.trim());
      console.log(`Resposta real: ${valido ? 'oi — passou' : 'falhou. ' + (erro?.mensagem ?? 'O programa não devolveu a resposta curta esperada. Confira o programa oficial.')}`);
      console.log(`Tokens informados: ${tokens ? JSON.stringify(tokens) : 'não informado'}`);
      if (!valido) process.exitCode = 1;
    }
  } finally { await encerrarProcessos(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const sinal of ['SIGINT', 'SIGTERM']) process.once(sinal, async () => { await encerrarProcessos(); process.exit(1); });
  await conferir();
}

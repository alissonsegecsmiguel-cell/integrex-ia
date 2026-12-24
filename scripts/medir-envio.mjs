import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ambienteSeguro, executar, localizarPrograma } from '../src/processos.mjs';
import { argumentosClaude } from '../src/conectores/claude.mjs';
import { argumentosCodex } from '../src/conectores/codex.mjs';
import { comPastaVazia, instrucaoBase } from '../src/conectores/comum.mjs';
import { montarEntrada } from '../src/contexto.mjs';

export async function medirEnvio() {
  return comPastaVazia(async pasta => {
    const resultados = [];
    for (const definicao of [
      { id: 'claude', programa: localizarPrograma('claude'), argumentos: () => argumentosClaude() },
      { id: 'codex', programa: localizarPrograma('codex'), argumentos: argumentosCodex }
    ]) {
      if (!definicao.programa) { resultados.push({ id: definicao.id, estado: 'não testado', motivo: 'Programa não encontrado' }); continue; }
      let caracteres = null;
      let ferramentas = null;
      let nomesFerramentas = [];
      let tamanhosCampos = {};
      let camposProtecao = [];
      const controlador = new AbortController();
      const servidor = createServer(async (pedido, resposta) => {
        const partes = [];
        for await (const pedaco of pedido) partes.push(pedaco);
        const texto = Buffer.concat(partes).toString('utf8');
        if (/\/(messages|responses)(\?|$)/.test(pedido.url)) {
          caracteres = texto.length;
          try { const corpo = JSON.parse(texto); ferramentas = corpo.tools?.length ?? 0; nomesFerramentas = (corpo.tools ?? []).map(ferramenta => ferramenta.name ?? ferramenta.type); tamanhosCampos = Object.fromEntries(Object.entries(corpo).map(([chave, valor]) => [chave, JSON.stringify(valor).length])); camposProtecao = Object.keys(corpo.safeguards ?? {}); } catch {}
          resposta.writeHead(401, { 'content-type': 'application/json' });
          resposta.end(JSON.stringify({ error: { type: 'authentication_error', message: 'Captura local encerrada; chave falsa.' } }));
          controlador.abort();
        } else {
          resposta.writeHead(200, { 'content-type': 'application/json' });
          resposta.end(JSON.stringify({ data: [] }));
        }
      });
      await new Promise(concluir => servidor.listen(0, '127.0.0.1', concluir));
      const endereco = `http://127.0.0.1:${servidor.address().port}`;
      const casa = join(pasta, `${definicao.id}-captura`);
      await mkdir(casa, { recursive: true });
      const ambiente = { ...ambienteSeguro(), ANTHROPIC_API_KEY: 'falsa-apenas-captura-local', ANTHROPIC_BASE_URL: endereco, OPENAI_API_KEY: 'falsa-apenas-captura-local', OPENAI_BASE_URL: `${endereco}/v1`, INTEGREX_CAPTURE_KEY: 'falsa-apenas-captura-local', CODEX_HOME: casa, CLAUDE_CONFIG_DIR: casa, HOME: casa, USERPROFILE: casa, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_TELEMETRY: '1', DISABLE_ERROR_REPORTING: '1', NO_PROXY: '127.0.0.1' };
      for (const chave of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) delete ambiente[chave];
      let argumentos = definicao.argumentos(pasta);
      if (definicao.id === 'codex') argumentos = [...argumentos.slice(0, -1), '--model', 'gpt-5.2-codex', '-c', 'model_provider="captura"', '-c', `model_providers.captura={name="Captura local",base_url="${endereco}/v1",wire_api="responses",env_key="INTEGREX_CAPTURE_KEY",requires_openai_auth=false}`, '-'];
      try {
        const resultado = await executar(definicao.programa, argumentos, { cwd: pasta, ambiente, sinal: controlador.signal, tempoMs: 20_000, entrada: montarEntrada('', [{ papel: 'usuario', texto: 'diga oi' }], instrucaoBase) });
        resultados.push({ id: definicao.id, estado: caracteres === null ? 'falhou' : 'medido', caracteres, ferramentas, nomesFerramentas, tamanhosCampos, camposProtecao, motivo: caracteres === null ? resultado.motivo ?? 'Não houve pedido de geração no servidor local' : null });
      } finally {
        servidor.closeAllConnections();
        await new Promise(concluir => servidor.close(concluir));
      }
    }
    return resultados;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const resultados = await medirEnvio();
  console.log(JSON.stringify(resultados, null, 2));
  if (resultados.some(resultado => resultado.estado !== 'medido' || resultado.caracteres > 6000 || resultado.nomesFerramentas.some(nome => /shell|exec|web|spawn|agent/i.test(nome)))) process.exitCode = 1;
}

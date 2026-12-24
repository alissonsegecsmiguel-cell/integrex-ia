// Verifica a atualização com o sistema aberto (tarefa 10): aviso quando a tela não monta e recarga com texto preservado.
import assert from 'node:assert/strict';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const raizProjeto = fileURLToPath(new URL('../', import.meta.url));
const prints = join(raizProjeto, 'relatorios/fila/prints/10');
await mkdir(prints, { recursive: true });
const portaLivre = () => new Promise(concluir => { const servidor = createServer(); servidor.listen(0, '127.0.0.1', () => { const { port } = servidor.address(); servidor.close(() => concluir(port)); }); });
const resultado = { prints: 0 };
await comPastaVazia(async raiz => {
  const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
  await writeFile(join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true }));
  const conectores = () => [criarSimulado({ id: 'claude', nome: 'Claude' }), criarSimulado({ id: 'codex', nome: 'ChatGPT' })];
  // 1. Import que falha: a cópia de publico/ sem dev.mjs simula servidor antigo com app.mjs novo.
  const quebrado = join(raiz, 'publico-quebrado');
  await cp(join(raizProjeto, 'publico'), quebrado, { recursive: true });
  await rm(join(quebrado, 'dev.mjs'));
  const porta = await portaLivre();
  let sistema = await criarServidor({ porta: 0, pastaDados, pastaPublico: quebrado, conectores: conectores() });
  try {
    await comNavegador(async browser => {
      for (const tema of ['claro', 'escuro']) {
        await browser.tema(tema); await browser.tamanho(tema === 'claro' ? 1440 : 390, tema === 'claro' ? 1000 : 844);
        await browser.abrir(sistema.endereco + '/');
        await browser.avaliar("new Promise(c => setTimeout(c, 5600))");
        const aviso = await browser.avaliar("({ visivel: !document.getElementById('aviso-versao').hidden, texto: document.getElementById('aviso-versao').textContent })");
        assert.equal(aviso.visivel, true, 'A tela não pode ficar muda.');
        assert.match(aviso.texto, /foi atualizado\. Feche esta janela, espere 2 minutos e abra de novo\./);
        await browser.capturar(join(prints, `aviso-versao-${tema}.png`)); resultado.prints++;
      }
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
  // 2. Janela aberta reconecta com servidor de outra marca: recarrega e preserva o texto do campo.
  sistema = await criarServidor({ porta, pastaDados, conectores: conectores(), marca: 'versao-a' });
  try {
    await comNavegador(async browser => {
      await browser.tema('claro'); await browser.tamanho(1440, 1000);
      await browser.abrir(sistema.endereco + '/');
      await browser.avaliar("new Promise(c => { (function ver() { if (document.documentElement.dataset.montado === '1') return c(); setTimeout(ver, 100); })(); })");
      await browser.avaliar("document.getElementById('pedido').value = 'Texto que não pode se perder'");
      await sistema.fechar();
      sistema = await criarServidor({ porta, pastaDados, conectores: conectores(), marca: 'versao-b' });
      await browser.avaliar("new Promise(c => setTimeout(c, 400))");
      await browser.avaliar("window.dispatchEvent(new Event('focus'))").catch(() => {});
      await browser.avaliar("new Promise(c => setTimeout(c, 2500))").catch(() => {});
      const depois = await browser.avaliar("new Promise(c => { const inicio = Date.now(); (function ver() { if (document.documentElement.dataset.montado === '1' || Date.now() - inicio > 8000) return c({ montado: document.documentElement.dataset.montado, texto: document.getElementById('pedido').value }); setTimeout(ver, 100); })(); })");
      resultado.recarga = depois;
      assert.deepEqual(depois, { montado: '1', texto: 'Texto que não pode se perder' });
      resultado.marcaNova = await browser.avaliar("fetch('/api/identidade').then(r => r.json()).then(v => v.marca)");
      assert.equal(resultado.marcaNova, 'versao-b');
      resultado.errosJavaScript = browser.erros.length;
    }, { origemLocal: `http://127.0.0.1:${porta}` });
  } finally { await sistema.fechar(); }
});
// 3. Memória do servidor com os arquivos da tela carregados.
resultado.memoriaMB = await new Promise((concluir, falhar) => {
  import('node:child_process').then(({ spawn }) => {
    const filho = spawn(process.execPath, ['--input-type=module', '-e', `import { criarServidor } from ${JSON.stringify(new URL('../src/servidor.mjs', import.meta.url).href)}; import { criarSimulado } from ${JSON.stringify(new URL('../src/conectores/simulado.mjs', import.meta.url).href)}; import { comPastaVazia } from ${JSON.stringify(new URL('../src/conectores/comum.mjs', import.meta.url).href)}; await comPastaVazia(async pasta => { const s = await criarServidor({ porta: 0, pastaDados: pasta, conectores: [criarSimulado({ id: 'claude', nome: 'Claude' })] }); await new Promise(c => setTimeout(c, 1500)); console.log((process.memoryUsage().rss / 1048576).toFixed(1)); await s.fechar(); });`], { stdio: ['ignore', 'pipe', 'inherit'] });
    let saida = ''; filho.stdout.on('data', pedaco => { saida += pedaco; }); filho.on('close', () => concluir(Number(saida.trim())));
  }).catch(falhar);
});
assert.ok(resultado.memoriaMB < 80, 'Memória acima de 80 MB: ' + resultado.memoriaMB);
console.log(JSON.stringify(resultado, null, 2));

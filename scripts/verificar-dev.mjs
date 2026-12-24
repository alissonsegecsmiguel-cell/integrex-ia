// Verifica o agente Dev pela tela, no Automático, numa área temporária fora das pastas reais.
// Padrão: IAs simuladas. Com --real, usa o Claude e o ChatGPT de verdade (aceite principal da tarefa 08).
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { esperarAbertura } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { conectores as reais } from '../src/conectores/lista.mjs';
import { executar, localizarPrograma } from '../src/processos.mjs';

const real = process.argv.includes('--real');
const raizSistema = fileURLToPath(new URL('../', import.meta.url));
const base = join(process.env.LOCALAPPDATA ?? raizSistema, 'integrex-ia', 'teste-dev-' + Date.now());
const area = join(base, 'area'); const pastaDados = join(base, 'dados');
const pastaPrints = join(raizSistema, 'relatorios/fila/prints/08');
await mkdir(join(pastaDados, 'agentes'), { recursive: true }); await mkdir(area, { recursive: true }); await mkdir(pastaPrints, { recursive: true });
const manual = 'C:\\projetos claude\\metodo-de-trabalho-ia.md';
const agente = (await readFile(join(raizSistema, 'dados/agentes/dev.md'), 'utf8').catch(() => readFile(join(raizSistema, 'exemplos/agentes/dev.md'), 'utf8')))
  .replace(/^area:.*$/m, 'area: ' + area).replace(/^manual:.*$/m, 'manual: ' + manual);
await writeFile(join(pastaDados, 'agentes', 'dev.md'), agente);
const programaGit = localizarPrograma('git');
const pagina = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cobrinha</title></head><body><canvas id="c" width="200" height="200"></canvas><p id="direcao">parada</p><script>document.addEventListener("keydown",e=>{if(e.key.startsWith("Arrow"))document.getElementById("direcao").textContent=e.key;});</script></body></html>';
const conectores = real ? reais : ['claude', 'codex'].map(id => criarSimulado({ id, nome: id === 'claude' ? 'Claude' : 'ChatGPT', trabalho: async ({ pasta, papel }) => {
  if (papel === 'planejar') return { texto: '## Diagnóstico\nJogo novo.\n## O que fazer\nindex.html com canvas e setas.', tokens: { entrada: 900, saida: 120 } };
  if (papel === 'conferir') return { texto: 'APROVADO', tokens: { entrada: 1200, saida: 10 } };
  await writeFile(join(pasta, 'index.html'), pagina);
  return { texto: '**O que ficou pronto**\nJogo da cobrinha.\n\n**O que ficou para trás**\nNada.\n\n**O que você precisa decidir**\nNada.\n\n**O que testar**\n1. Abrir e usar as setas.', tokens: { entrada: 3000, saida: 900 } };
} }));
const resultado = { real, area: base };
// Pastas de arquivos já escolhidas (nenhuma): a tela de primeira abertura não entra no caminho do teste.
await (await import('node:fs/promises')).writeFile((await import('node:path')).join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true })).catch(() => {});
const sistema = await criarServidor({ porta: 0, pastaDados, conectores, programaGit, abrirPasta: async caminho => { resultado.aberto = caminho; } });
try {
  await comNavegador(async browser => {
    await browser.tema('claro'); await browser.tamanho(1440, 1000);
    await browser.abrir(sistema.endereco + '/');
    await browser.avaliar(esperarAbertura);
    await browser.avaliar("new Promise(concluir => setTimeout(concluir, 800))");
    await browser.avaliar("document.getElementById('pedido').value = 'Me ajude a construir um jogo de cobrinha'; document.getElementById('pedido').focus()");
    await browser.tecla('Enter', 'Enter', 13);
    // Consultas curtas repetidas: cada comando do navegador tem prazo de 10 s, e o Dev real leva minutos.
    const esperar = async (condicao, limiteMs, mensagem) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > limiteMs) throw new Error(mensagem); await new Promise(concluir => setTimeout(concluir, 1000)); } };
    await esperar("Boolean(document.querySelector('.ix-dev-etapas li'))", 60_000, 'O Dev não começou.');
    await browser.capturar(join(pastaPrints, `dev-trabalhando-${real ? 'real' : 'simulado'}.png`));
    const inicio = Date.now();
    await esperar("document.querySelector('.ix-enviar').getAttribute('aria-label') === 'Enviar pedido' && document.getElementById('situacao').hidden", real ? 1_500_000 : 60_000, 'O Dev não terminou a tempo.');
    resultado.segundos = Math.round((Date.now() - inicio) / 1000);
    const tela = await browser.avaliar("(() => { const ultima = [...document.querySelectorAll('#mensagens .ix-resposta')].at(-1); return { erro: document.getElementById('erro').hidden ? '' : document.getElementById('erro').textContent, relato: ultima?.querySelector('.ix-formatado')?.textContent ?? '', info: [...(ultima?.querySelectorAll('.ix-dev-info li') ?? [])].map(item => item.textContent), botoes: [...(ultima?.querySelectorAll('.ix-dev-acoes button') ?? [])].map(botao => botao.textContent) }; })()");
    await browser.avaliar("document.querySelector('.ix-app-conversa').scrollTop = 1e9");
    await browser.capturar(join(pastaPrints, `dev-relato-${real ? 'real' : 'simulado'}.png`));
    resultado.tela = tela;
    assert.equal(tela.erro, '', tela.erro);
    assert.match(tela.relato, /pronto/i);
    assert.ok(tela.botoes.includes('Abrir') && tela.botoes.includes('Abrir pasta') && tela.botoes.includes('Desfazer'), JSON.stringify(tela.botoes));
    const projetos = await readdir(area);
    assert.equal(projetos.length, 1); resultado.projeto = projetos[0];
    const pasta = join(area, projetos[0]);
    resultado.log = (await executar(programaGit, ['log', '--oneline'], { cwd: pasta })).stdout.trim().split('\n');
    resultado.status = (await executar(programaGit, ['status', '--porcelain'], { cwd: pasta })).stdout.trim();
    assert.ok(resultado.log.length >= 2 && resultado.status === '', 'Commit do Dev e projeto limpo.');
    await browser.avaliar("[...document.querySelectorAll('.ix-dev-acoes button')].find(botao => botao.textContent === 'Abrir').click(); new Promise(concluir => setTimeout(concluir, 300))");
    assert.equal(resultado.aberto, join(pasta, 'index.html'));
    // O jogo abre e responde às setas: o desenho do canvas muda depois de apertar as setas.
    await browser.abrir(join(pasta, 'index.html'));
    const quadro = "(() => { const telas = [...document.querySelectorAll('canvas')]; return telas.map(tela => tela.toDataURL()).join('|') + '|' + document.body.innerText; })()";
    // Como uma pessoa: aperta o botão de começar, se houver, e depois as setas.
    await browser.avaliar("[...document.querySelectorAll('button')].find(botao => /jogar|começar|comecar|iniciar|start/i.test(botao.textContent))?.click(); new Promise(concluir => setTimeout(concluir, 300))");
    const antes = await browser.avaliar(quadro);
    for (const [tecla, codigo, numero] of [['ArrowDown', 'ArrowDown', 40], ['ArrowRight', 'ArrowRight', 39], ['ArrowUp', 'ArrowUp', 38]]) { await browser.tecla(tecla, codigo, numero); await browser.avaliar("new Promise(concluir => setTimeout(concluir, 400))"); }
    const depois = await browser.avaliar(quadro);
    resultado.respondeAsSetas = antes !== depois;
    await browser.capturar(join(pastaPrints, `jogo-${real ? 'real' : 'simulado'}.png`));
    assert.ok(resultado.respondeAsSetas, 'O jogo não mudou depois das setas.');
    const conversa = JSON.parse(await readFile(join(pastaDados, 'conversas', (await readdir(join(pastaDados, 'conversas')))[0]), 'utf8'));
    resultado.tokens = conversa.mensagens.at(-1).dev.tokens;
    resultado.errosJavaScript = browser.erros.length;
  }, { origemLocal: sistema.endereco });
} finally {
  await sistema.fechar();
  if (!process.argv.includes('--manter')) await rm(base, { recursive: true, force: true }).catch(() => {});
}
console.log(JSON.stringify(resultado, null, 2));

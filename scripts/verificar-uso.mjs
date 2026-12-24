// Verifica anel, dica e painel de uso na tela real, com três IAs simuladas em níveis diferentes. Nenhuma IA real é chamada.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { conectorSimulado, contraste, esperarAbertura } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const pasta = join(raiz, 'relatorios/fila/prints/04a');
await mkdir(pasta, { recursive: true });
const resultado = { cenarios: 0, prints: 0, menorContraste: Infinity };

await comPastaVazia(async pastaDados => {
  const conectores = [
    conectorSimulado('claude', 'Claude', [[300, 38, 2.5], [10_080, 41, 83]]),
    conectorSimulado('codex', 'ChatGPT', [[300, 91, 1], [10_080, 30, 90]]),
    conectorSimulado('terceira', 'IA de teste', [[300, 100, 2.5], [10_080, 52, 100]])
  ];
  // Pastas de arquivos já escolhidas (nenhuma): a tela de primeira abertura não entra no caminho do teste.
  await (await import('node:fs/promises')).writeFile((await import('node:path')).join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true })).catch(() => {});
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores });
  await writeFile(join(pastaDados, 'regras.json'), JSON.stringify([{ nome: 'Planilhas', ia: 'terceira', palavras: ['planilha'], peso: 3 }]));
  try {
    await comNavegador(async browser => {
      for (const tema of ['claro', 'escuro']) {
        await browser.tema(tema);
        for (const largura of [1440, 390]) {
          const altura = largura === 390 ? 844 : 1000;
          await browser.tamanho(largura, altura, largura === 390);
          await browser.abrir(sistema.endereco + '/');
          await browser.avaliar(esperarAbertura);
          await browser.avaliar("new Promise(concluir => { (function ver() { if (document.querySelector('.ix-trilho [data-uso=claude]')?.dataset.nivel === 'normal') return concluir(); setTimeout(ver, 50); })(); })");
          const aneis = await browser.avaliar("[...document.querySelectorAll('.ix-trilho .ix-uso-icone')].map(anel => ({ nivel: anel.dataset.nivel, linhas: anel.dataset.dica.split('\\n'), destaque: anel.dataset.dicaDestaque ?? null, riscado: anel.querySelectorAll('path').length, progresso: anel.querySelector('.ix-anel-progresso')?.getAttribute('stroke-dasharray') ?? null, cor: getComputedStyle(anel).color }))");
          assert.deepEqual(aneis.map(anel => anel.nivel), ['normal', 'perto', 'esgotado']);
          assert.deepEqual(aneis.map(anel => anel.linhas[0]), ['Claude', 'ChatGPT', 'IA de teste']);
          // Cobrindo o nome, a forma de ler é a mesma: mesmas linhas, na mesma ordem, com o mesmo padrão.
          const forma = linhas => linhas.slice(1).map(linha => linha.replace(/\d+% livre/, 'N% livre').replace(/volta .*?(\(|$)/, 'volta X$1').trim());
          for (const anel of aneis) assert.deepEqual(forma(anel.linhas).map(linha => linha.split(':')[0]), ['5 horas', 'Semana']);
          assert.deepEqual(aneis[0].linhas.slice(1), ['5 horas: 62% livre, volta às ' + aneis[0].linhas[1].slice(-5), 'Semana: 59% livre, volta ' + aneis[0].linhas[2].split('volta ')[1]]);
          assert.match(aneis[1].linhas[1], /^5 horas: 9% livre, volta às \d\d:\d\d \(perto do fim\)$/);
          assert.match(aneis[2].linhas[1], /^5 horas: 0% livre, volta às \d\d:\d\d \(esgotado\)$/);
          assert.deepEqual(aneis.map(anel => anel.destaque), [null, '1', '1']);
          assert.deepEqual(aneis.map(anel => anel.riscado), [0, 0, 1]);
          assert.deepEqual(aneis.map(anel => anel.progresso), ['59 100', '9 100', null]);
          assert.equal(aneis[1].cor, aneis[2].cor, 'Perto do fim e esgotado usam o mesmo vermelho.');
          assert.notEqual(aneis[0].cor, aneis[1].cor);
          // Nenhum anel fora da lateral e do painel; perto do campo, uma linha curta por IA abaixo de 20% que o modo pode usar.
          assert.equal(await browser.avaliar("[...document.querySelectorAll('.ix-uso-icone')].filter(anel => !anel.closest('.ix-trilho, dialog')).length"), 0);
          const linhas = () => browser.avaliar("[...document.querySelectorAll('#uso-baixo .ix-aviso-uso')].map(linha => [linha.dataset.nivel, linha.textContent])");
          assert.deepEqual((await linhas()).map(([nivel]) => nivel), ['perto', 'esgotado']);
          assert.match((await linhas())[1][1], /^IA de teste esgotado, volta às \d\d:\d\d·Usar Claude$/);
          await browser.avaliar("document.querySelector('[data-modo=\"ia:claude\"]').click()");
          assert.deepEqual(await linhas(), [], 'Some quando a IA com problema não vai ser usada.');
          await browser.avaliar("document.querySelector('[data-modo=\"ia:codex\"]').click()");
          assert.equal((await linhas()).length, 1);
          await browser.avaliar("document.querySelector('#uso-baixo button').click()");
          assert.equal(await browser.avaliar("document.querySelector('[data-modo=\"ia:claude\"]').getAttribute('aria-pressed')"), 'true');
          await browser.avaliar("document.querySelector('[data-modo=automatico]').click()");
          // Campo com foco: uma borda só, a de fora mais forte; o texto não ganha caixa própria.
          await browser.avaliar("document.getElementById('pedido').focus()");
          const foco = await browser.avaliar("(() => { const campo = getComputedStyle(document.getElementById('pedido')); const editor = getComputedStyle(document.querySelector('.ix-editor')); return { contorno: campo.outlineStyle, sombra: editor.boxShadow, borda: editor.borderTopColor }; })()");
          assert.equal(foco.contorno, 'none'); assert.notEqual(foco.sombra, 'none');
          await browser.capturar(join(pasta, `campo-foco-${tema}-${largura}.png`)); resultado.prints++;
          await browser.capturar(join(pasta, `aneis-${tema}-${largura}.png`)); resultado.prints++;
          // Dica de cada anel pelo teclado, sempre dentro da tela e com a linha apertada colorida.
          for (const indice of [0, 1, 2]) {
            await browser.avaliar(`document.querySelectorAll('.ix-trilho .ix-uso-icone')[${indice}].focus()`);
            const dica = await browser.avaliar("(() => { const dica = document.getElementById('dica'); const area = dica.getBoundingClientRect(); return { oculta: dica.hidden, linhas: dica.querySelectorAll('.ix-dica-linha').length, destacadas: [...dica.querySelectorAll('[data-nivel]')].map(linha => linha.textContent), area: area.toJSON() }; })()");
            assert.equal(dica.oculta, false); assert.equal(dica.linhas, 3);
            assert.ok(dica.area.left >= 0 && dica.area.right <= largura && dica.area.top >= 0 && dica.area.bottom <= altura, JSON.stringify(dica.area));
            assert.equal(dica.destacadas.length, indice === 0 ? 0 : 1);
            const cores = await browser.avaliar(contraste);
            assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
            resultado.menorContraste = Math.min(resultado.menorContraste, cores.menor);
            if (indice === 1) { await browser.capturar(join(pasta, `dica-${tema}-${largura}.png`)); resultado.prints++; }
            resultado.cenarios++;
          }
          // Painel único com as três IAs, colunas alinhadas e um botão que atualiza todas.
          await browser.avaliar("document.querySelector('.ix-trilho .ix-uso-icone').click(); new Promise(concluir => setTimeout(concluir, 200))");
          const painel = await browser.avaliar("(() => { const tabela = document.querySelector('dialog[open] .ix-uso-tabela'); return { colunas: [...tabela.querySelectorAll('thead th')].map(celula => celula.textContent), linhas: [...tabela.querySelectorAll('tbody tr')].map(linha => [...linha.children].map(celula => celula.textContent)), destacadas: [...tabela.querySelectorAll('td[data-nivel]')].map(celula => celula.dataset.nivel), largura: document.documentElement.scrollWidth }; })()");
          assert.deepEqual(painel.colunas, ['IA', '5 horas', 'Semana', 'Leitura']);
          assert.deepEqual(painel.linhas.map(linha => linha[0]), ['Claude', 'ChatGPT', 'IA de teste']);
          assert.ok(painel.linhas.every(linha => linha.length === 4 && /^lido /.test(linha[3])));
          assert.deepEqual(painel.destacadas, ['perto', 'esgotado']);
          assert.ok(painel.largura <= largura);
          const cores = await browser.avaliar(contraste);
          assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
          resultado.menorContraste = Math.min(resultado.menorContraste, cores.menor);
          await browser.capturar(join(pasta, `painel-${tema}-${largura}.png`)); resultado.prints++;
          await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(botao => botao.textContent === 'Atualizar uso').click(); new Promise(concluir => setTimeout(concluir, 300))");
          assert.equal(await browser.avaliar("document.querySelectorAll('dialog[open] .ix-uso-tabela tbody tr').length"), 3);
          await browser.tecla('Escape', 'Escape', 27);
          resultado.cenarios++;
        }
      }
      // Automático com regra apontando para IA esgotada: pergunta antes de enviar e nunca troca sozinho.
      await browser.tema('claro'); await browser.tamanho(1440, 1000);
      await browser.abrir(sistema.endereco + '/');
      await browser.avaliar(esperarAbertura);
      await browser.avaliar("new Promise(concluir => { (function ver() { if (document.querySelector('.ix-trilho [data-uso=terceira]')?.dataset.nivel === 'esgotado') return concluir(); setTimeout(ver, 50); })(); })");
      await browser.avaliar("document.getElementById('pedido').value = 'Monte uma planilha simples'; document.querySelector('form').requestSubmit(); new Promise(concluir => setTimeout(concluir, 400))");
      const aviso = await browser.avaliar("(() => { const caixa = document.querySelector('dialog[data-aviso=esgotada]'); return caixa ? { texto: caixa.textContent, botoes: [...caixa.querySelectorAll('.ix-pilha button')].map(botao => botao.textContent), respostas: document.querySelectorAll('#mensagens .ix-resposta').length } : null; })()");
      assert.ok(aviso, 'O aviso antes de enviar não apareceu.');
      assert.match(aviso.texto, /IA de teste .*esgotado/);
      assert.deepEqual(aviso.botoes.filter(texto => texto !== 'Fechar ia sem limite'), ['Enviar para Claude', 'Enviar para IA de teste mesmo assim', 'Cancelar']);
      assert.equal(aviso.respostas, 0, 'Nada foi enviado antes da escolha.');
      await browser.capturar(join(pasta, 'aviso-antes-de-enviar-claro.png')); resultado.prints++;
      await browser.avaliar("[...document.querySelectorAll('dialog[data-aviso=esgotada] button')].find(botao => botao.textContent === 'Enviar para Claude').click()");
      await browser.avaliar("new Promise(concluir => { (function ver() { if (document.querySelector('#mensagens .ix-resposta')) return concluir(); setTimeout(ver, 50); })(); })");
      assert.match(await browser.avaliar("document.querySelector('#mensagens .ix-resposta button').getAttribute('aria-label')"), /^Claude/);
      assert.equal(await browser.avaliar("document.querySelector('[data-modo=automatico]').getAttribute('aria-pressed')"), 'true', 'O modo continua Automático.');
      // Protótipo aprovado com o campo em foco, para comparar com os prints campo-foco-*.
      const prototipo = join(raiz, 'referencias/visual-2026-12-24/prototipo-minimalista.html');
      for (const tema of ['claro', 'escuro']) for (const largura of [1440, 390]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.abrir(prototipo);
        await browser.avaliar("document.getElementById('msg').focus()");
        await browser.capturar(join(pasta, `prototipo-campo-foco-${tema}-${largura}.png`)); resultado.prints++;
      }
      // Sistema fechado com a janela aberta: a página explica como reabrir.
      await browser.tema('claro'); await browser.tamanho(1440, 1000);
      await browser.abrir(sistema.endereco + '/');
      await browser.avaliar(esperarAbertura);
      await sistema.fechar();
      const queda = await browser.avaliar("new Promise(concluir => { const inicio = Date.now(); (function ver() { const erro = document.getElementById('erro'); if (!erro.hidden || Date.now() - inicio > 5000) return concluir(erro.hidden ? '' : erro.textContent); setTimeout(ver, 100); })(); })");
      assert.match(queda, /Abra de novo pelo ícone INTEGREX\.IA.*Win \+ R, digitando ia/);
      await browser.capturar(join(pasta, 'sistema-fechado-claro.png')); resultado.prints++;
      // Catálogo: amostras dos níveis, dica e painel, nos dois temas.
      await browser.tamanho(1440, 1000);
      for (const tema of ['claro', 'escuro']) {
        await browser.abrir(join(raiz, 'docs/catalogo/design-system__integrex-ia.html'));
        await browser.avaliar(`document.documentElement.dataset.tema = ${JSON.stringify(tema)}; document.body.dataset.catalogo = ''; document.getElementById('uso-planos').scrollIntoView(); new Promise(concluir => setTimeout(concluir, 300))`);
        await browser.avaliar("document.querySelectorAll('#amostras-uso .ix-uso-icone')[3].focus()");
        await browser.capturar(join(pasta, `catalogo-niveis-dica-${tema}.png`)); resultado.prints++;
        await browser.avaliar("document.querySelectorAll('#amostras-uso .ix-uso-icone')[4].click()");
        await browser.capturar(join(pasta, `catalogo-painel-${tema}.png`)); resultado.prints++;
      }
      resultado.errosJavaScript = browser.erros.length;
      resultado.pedidosExternos = browser.externas.length;
      assert.deepEqual(browser.erros, []); assert.deepEqual(browser.externas, []);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
console.log(JSON.stringify({ ...resultado, pastaPrints: 'relatorios/fila/prints/04a/' }, null, 2));

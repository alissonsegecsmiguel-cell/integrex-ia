import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const arquivo = join(raiz, 'docs/catalogo/design-system__integrex-ia.html');
const prototipo = join(raiz, 'referencias/visual-2026-12-24/prototipo-minimalista.html');
const pasta = join(raiz, 'relatorios/fila/prints/03a');
await mkdir(pasta, { recursive: true });
const modos = ['automatico', 'claude', 'chatgpt', 'comparar', 'revisar'];
const chavesPrototipo = ['auto', 'claude', 'gpt', 'dois', 'rev'];
const contraste = String.raw`(() => {
  function rgb(texto) { const numeros = texto.match(/[\d.]+/g)?.map(Number) ?? [0,0,0]; return [...numeros.slice(0,3), numeros[3] ?? 1]; }
  function fundo(elemento) {
    if (!elemento) return [255,255,255,1];
    const cor = rgb(getComputedStyle(elemento).backgroundColor);
    if (cor[3] === 1) return cor;
    const anterior = fundo(elemento.parentElement);
    return cor.slice(0,3).map((canal, indice) => canal * cor[3] + anterior[indice] * (1-cor[3])).concat(1);
  }
  function luminancia(cor) { return cor.slice(0,3).map(canal => { const valor = canal/255; return valor <= .04045 ? valor/12.92 : ((valor+.055)/1.055)**2.4; }).reduce((soma, canal, indice) => soma + canal * [.2126,.7152,.0722][indice], 0); }
  const falhas = [];
  let menor = Infinity;
  const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textos.nextNode()) {
    const nodo = textos.currentNode;
    const elemento = nodo.parentElement;
    if (!nodo.textContent.trim() || !elemento || elemento.closest('script,style,[hidden],dialog:not([open])') || !elemento.getClientRects().length) continue;
    const estilo = getComputedStyle(elemento);
    if (estilo.visibility !== 'visible') continue;
    const frente = luminancia(rgb(estilo.color));
    const atras = luminancia(fundo(elemento));
    const razao = (Math.max(frente,atras)+.05)/(Math.min(frente,atras)+.05);
    menor = Math.min(menor,razao);
    if (razao + .01 < 4.5) falhas.push({ texto:nodo.textContent.trim().slice(0,70), razao:Math.round(razao*100)/100 });
  }
  return { menor:Math.round(menor*100)/100, falhas };
})()`;
const medidas = [];
const referencias = [];
const comparacoes = [];
const contrastes = [];
await comNavegador(async browser => {
  for (const tema of ['claro', 'escuro']) {
    await browser.tema(tema);
    for (const largura of [1440, 1024, 760, 390]) {
      const altura = largura === 390 ? 844 : 1000;
      await browser.tamanho(largura, altura);
      const originais = new Map();
      if (existsSync(prototipo) && [1440, 390].includes(largura)) {
        await browser.abrir(prototipo);
        for (const [indice, modo] of modos.entries()) {
          await browser.avaliar('ir(' + JSON.stringify(chavesPrototipo[indice]) + ')');
          const metricas = await browser.avaliar("({editor:document.querySelector('.campo').getBoundingClientRect().toJSON(),trilho:document.querySelector('aside').getBoundingClientRect().width})");
          referencias.push({ tema, largura, modo, ...metricas });
          originais.set(modo, await browser.capturar(join(pasta, 'referencia-' + modo + '-' + tema + '-' + largura + '.png')));
        }
      }
      await browser.abrir(arquivo);
      await browser.avaliar('document.documentElement.dataset.tema = ' + JSON.stringify(tema));
      const atuais = new Map();
      for (const modo of modos) {
        await browser.avaliar('document.activeElement.blur(); esconderDica(); selecionarModo(' + JSON.stringify(modo) + ')');
        const medida = await browser.avaliar(String.raw`(() => {
          const editor = document.querySelector('.ix-editor').getBoundingClientRect();
          const trilho = document.querySelector('.ix-trilho').getBoundingClientRect();
          const texto = document.querySelector('[data-painel-modo]:not([hidden]) [data-texto-resposta]');
          const original = texto.textContent;
          texto.textContent = 'Texto longo para leitura. '.repeat(80) + 'palavramuitolonga'.repeat(50);
          const larguraDocumento = document.documentElement.scrollWidth;
          const larguraConversa = document.querySelector('[data-conversa]').scrollWidth;
          texto.textContent = original;
          const fora = [...document.querySelectorAll('.ix-app button,.ix-app textarea,.ix-editor,.ix-mensagem')].filter(elemento => elemento.getClientRects().length).filter(elemento => { const area = elemento.getBoundingClientRect(); return area.left < -1 || area.right > innerWidth+1; }).map(elemento => elemento.className);
          const pequenos = [...document.querySelectorAll('.ix-app button')].filter(elemento => elemento.getClientRects().length).filter(elemento => { const area = elemento.getBoundingClientRect(); return area.width < 35.9 || area.height < 35.9; }).map(elemento => elemento.getAttribute('aria-label'));
          const semNome = [...document.querySelectorAll('button.ix-acao')].filter(elemento => !elemento.getAttribute('aria-label') || !elemento.dataset.dica).map(elemento => elemento.dataset.acao);
          const textos = [];
          const walker = document.createTreeWalker(document.querySelector('.ix-app'), NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const nodo = walker.currentNode;
            if (nodo.textContent.trim() && !nodo.parentElement.closest('[data-conversa],[hidden]') && nodo.parentElement.getClientRects().length && getComputedStyle(nodo.parentElement).display !== 'none') textos.push(nodo.textContent.trim());
          }
          return { editor:editor.toJSON(), trilho:trilho.width, larguraDocumento, larguraConversa, fora, pequenos, semNome, textos };
        })()`);
        assert.ok(medida.larguraDocumento <= largura, 'Documento alargado');
        assert.ok(medida.larguraConversa <= largura, 'Conversa alargada');
        assert.deepEqual(medida.fora, []);
        assert.deepEqual(medida.pequenos, []);
        assert.deepEqual(medida.semNome, []);
        assert.equal(medida.textos.length, 1, JSON.stringify(medida.textos));
        assert.equal(Math.round(medida.editor.bottom), altura - 20);
        assert.ok(medida.editor.y > 0);
        assert.equal(medida.trilho, largura <= 560 ? 48 : 56);
        medidas.push({ tema, largura, modo, ...medida });
        const cores = await browser.avaliar(contraste);
        assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
        contrastes.push({ tema, largura, modo, ...cores });
        if ([1440, 390].includes(largura)) atuais.set(modo, await browser.capturar(join(pasta, 'chat-' + modo + '-' + tema + '-' + largura + '.png')));
      }
      if ([1440, 390].includes(largura)) {
        for (const modo of modos) if (originais.has(modo)) comparacoes.push({ tema, largura, altura, modo, original: originais.get(modo), atual: atuais.get(modo) });
      }
    }
  }
  await browser.tamanho(1440, 1000);
  await browser.abrir(arquivo);
  await browser.avaliar("document.documentElement.dataset.tema='claro'");
  for (const seletor of ['.ix-app [data-acao=conversas]', '.ix-app [data-acao=configuracoes]', '.ix-enviar']) {
    const area = await browser.avaliar("document.querySelector("+JSON.stringify(seletor)+").getBoundingClientRect().toJSON()");
    await browser.enviar('Input.dispatchMouseEvent', { type:'mouseMoved', x:area.x+area.width/2, y:area.y+area.height/2 });
    const dica = await browser.avaliar("({oculta:document.getElementById('dica').hidden,area:document.getElementById('dica').getBoundingClientRect().toJSON()})");
    assert.equal(dica.oculta,false);
    assert.ok(dica.area.left>=0 && dica.area.right<=1440 && dica.area.top>=0 && dica.area.bottom<=1000);
  }
  await browser.capturar(join(pasta, 'dica-mouse-claro-1440.png'));
  await browser.enviar('Input.dispatchMouseEvent',{type:'mouseMoved',x:1000,y:500});
  await browser.tamanho(390, 844);
  await browser.abrir(arquivo);
  await browser.avaliar("document.documentElement.dataset.tema='claro';document.querySelector('.ix-app [data-acao=conversas]').click()");
  assert.equal(await browser.avaliar("document.getElementById('conversas').open"), true);
  await browser.capturar(join(pasta, 'lateral-aberta-claro-390.png'));
  for (let indice = 0; indice < 12; indice++) {
    await browser.tecla('Tab', 'Tab', 9);
    assert.equal(await browser.avaliar("document.activeElement.closest('dialog')?.id"), 'conversas');
  }
  await browser.tecla('Escape', 'Escape', 27);
  assert.equal(await browser.avaliar("document.getElementById('conversas').open"), false);
  assert.equal(await browser.avaliar("document.activeElement.dataset.acao"), 'conversas');
  await browser.avaliar("document.documentElement.dataset.tema='escuro';document.querySelector('.ix-enviar').focus()");
  assert.equal(await browser.avaliar("document.getElementById('dica').hidden"), false);
  await browser.capturar(join(pasta, 'dica-teclado-escuro-390.png'));
  const controles = await browser.avaliar("[...document.querySelectorAll('.ix-app button')].filter(botao=>botao.getClientRects().length).map(botao=>botao.getAttribute('aria-label'))");
  for (const [indice, nome] of controles.entries()) {
    await browser.avaliar("(() => {const botao=[...document.querySelectorAll('.ix-app button')].filter(elemento=>elemento.getClientRects().length)[" + indice + "];botao.blur();botao.focus();})()");
    const foco = await browser.avaliar("({visivel:document.activeElement.matches(':focus-visible'),contorno:parseFloat(getComputedStyle(document.activeElement).outlineWidth),dica:document.getElementById('dica').getBoundingClientRect().toJSON(),oculta:document.getElementById('dica').hidden})");
    assert.equal(foco.visivel, true, nome);
    assert.ok(foco.contorno >= 2);
    assert.equal(foco.oculta, false, nome);
    assert.ok(foco.dica.left >= 0 && foco.dica.right <= 390 && foco.dica.top >= 0 && foco.dica.bottom <= 844, nome);
  }
  await browser.tecla('Escape', 'Escape', 27);
  assert.equal(await browser.avaliar("document.getElementById('dica').hidden"), true);
  await browser.avaliar("document.querySelector('[data-modo=automatico]').focus()");
  await browser.tecla('ArrowRight', 'ArrowRight', 39);
  assert.equal(await browser.avaliar("document.activeElement.dataset.modo"), 'claude');
  await browser.tecla('End', 'End', 35);
  assert.equal(await browser.avaliar("document.activeElement.dataset.modo"), 'revisar');
  await browser.tecla('Home', 'Home', 36);
  assert.equal(await browser.avaliar("document.activeElement.dataset.modo"), 'automatico');
  await browser.avaliar("document.querySelector('.ix-app [data-acao=esforco]').focus()");
  await browser.tecla(' ', 'Space', 32);
  assert.equal(await browser.avaliar("document.activeElement.getAttribute('aria-pressed')"), 'true');
  assert.equal(await browser.avaliar("document.activeElement.classList.contains('ix-alterado')"), true);
  await browser.avaliar("document.querySelector('.ix-app [data-acao=historico]').click();document.querySelector('.ix-app [data-acao=agente]').click()");
  assert.equal(await browser.avaliar("document.getElementById('agentes').open"), true);
  await browser.avaliar("document.querySelectorAll('[data-acao=escolher-agente]')[1].click()");
  assert.equal(await browser.avaliar("document.querySelector('.ix-app [data-acao=agente]').classList.contains('ix-alterado')"), true);
  await browser.avaliar("document.querySelector('.ix-editor').requestSubmit()");
  assert.equal(await browser.avaliar("document.getElementById('pedido').getAttribute('aria-invalid')"), 'true');
  await browser.avaliar("document.getElementById('pedido').value='<img src=x onerror=alert(1)> ação & 100%';document.querySelector('.ix-editor').requestSubmit()");
  assert.equal(await browser.avaliar("document.querySelector('[data-conversa] img') === null"), true);
  assert.equal(await browser.avaliar("document.querySelector('[data-conversa]').textContent.includes('<img src=x onerror=alert(1)>')"), true);
  await browser.avaliar("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('Sem cópia no teste')}}});document.querySelector('[data-painel-modo]:not([hidden]) [data-acao=copiar]').click();new Promise(concluir=>queueMicrotask(concluir))");
  assert.equal(await browser.avaliar("document.getElementById('copiar-manual').open"), true);
  await browser.tecla('Escape', 'Escape', 27);
  await browser.avaliar("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async texto=>{globalThis.textoCopiado=texto;}}});document.querySelector('[data-painel-modo]:not([hidden]) [data-acao=copiar]').click();new Promise(concluir=>queueMicrotask(concluir))");
  assert.equal(await browser.avaliar("typeof globalThis.textoCopiado"), 'string');
  await browser.avaliar("document.querySelector('[data-painel-modo]:not([hidden]) [data-acao=refazer]').click()");
  assert.equal(await browser.avaliar("document.querySelector('[data-painel-modo]:not([hidden]) [data-acao=autor]').dataset.cor"), '2');
  await browser.avaliar("document.querySelector('[data-painel-modo]:not([hidden]) [data-acao=salvar]').click()");
  assert.equal(await browser.avaliar("document.getElementById('salvar').open"), true);
  await browser.avaliar("document.getElementById('salvar-formato').value='txt';document.querySelector('[data-acao=confirmar-salvar]').click()");
  assert.match(await browser.avaliar("document.getElementById('salvar-caminho').textContent"), /dados\/salvos\/resposta\.txt/);
  assert.equal(await browser.avaliar("document.activeElement.dataset.acao"), 'abrir-pasta');
  await browser.tecla('Escape', 'Escape', 27);
  await browser.avaliar("selecionarModo('comparar');document.querySelector('[data-painel-modo=comparar] [data-acao=preferir]').click()");
  assert.equal(await browser.avaliar("document.querySelector('[data-painel-modo=comparar] [data-acao=preferir]').getAttribute('aria-pressed')"), 'true');
  await browser.avaliar("selecionarModo('revisar');document.querySelector('[data-painel-modo=revisar] [data-acao=etapas]').click()");
  assert.equal(await browser.avaliar("document.getElementById('etapas').open"), true);
  await browser.tecla('Escape', 'Escape', 27);
  await browser.avaliar("document.querySelector('.ix-app [data-acao=conversas]').click();document.querySelector('[data-acao=apagar]').click()");
  assert.equal(await browser.avaliar("document.getElementById('confirmar-apagar').open"), true);
  await browser.tecla('Escape', 'Escape', 27);
  assert.equal(await browser.avaliar("document.querySelectorAll('#conversas li').length"), 3);
  await browser.avaliar("document.querySelector('[data-acao=apagar]').click();document.querySelector('[data-acao=confirmar-apagar]').click()");
  assert.equal(await browser.avaliar("document.querySelectorAll('#conversas li').length"), 2);
  await browser.tecla('Escape', 'Escape', 27);
  await browser.avaliar("document.querySelector('.ix-app [data-acao=nova]').click()");
  assert.equal(await browser.avaliar("document.getElementById('conversa-vazia').hidden"), false);
  await browser.avaliar("document.querySelector('.ix-app [data-acao=configuracoes]').click();document.querySelector('[data-acao=catalogo]').click()");
  assert.equal(await browser.avaliar("document.body.hasAttribute('data-catalogo')"), true);
  const codigo = await browser.avaliar("(() => {const elemento=document.querySelector('.ix-codigo code');elemento.textContent+='\\n'+'codigo_largo_'.repeat(100);return {pagina:document.documentElement.scrollWidth,codigo:elemento.closest('pre').getBoundingClientRect().right};})()");
  assert.ok(codigo.pagina <= 390);
  assert.ok(codigo.codigo <= 390);
  for (const tema of ['claro','escuro']) {
    await browser.avaliar('document.documentElement.dataset.tema='+JSON.stringify(tema));
    const cores = await browser.avaliar(contraste);
    assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
  }
  const niveis = await browser.avaliar("[...document.querySelectorAll('#amostras-uso .ix-uso-icone')].map(anel => anel.dataset.nivel)");
  assert.deepEqual(niveis, ['normal', 'atencao', 'atencao', 'perto', 'esgotado', 'desconhecido', 'desconhecido']);
  await browser.avaliar("document.getElementById('amostras-uso').querySelectorAll('.ix-uso-icone')[3].focus()");
  assert.deepEqual(await browser.avaliar("[...document.querySelectorAll('#dica .ix-dica-linha')].map(linha => [linha.textContent, linha.dataset.nivel ?? null])"), [['Claude', null], ['5 horas: 9% livre, volta às 14:30 (perto do fim)', 'perto'], ['Semana: 59% livre, volta domingo às 23:20', null]]);
  await browser.avaliar("document.getElementById('amostras-uso').querySelectorAll('.ix-uso-icone')[5].click()");
  assert.deepEqual(await browser.avaliar("[...document.querySelectorAll('#uso-linhas tr')].map(linha => linha.children[1].textContent)"), ['não informado', '81% livre, volta às 16:10']);
  await browser.tecla('Escape', 'Escape', 27);
  await browser.tecla('Escape', 'Escape', 27);
  await browser.avaliar("document.querySelector('[data-acao=cancelar]').click();document.querySelector('[data-acao=indisponivel]').click()");
  assert.match(await browser.avaliar("document.getElementById('espera-texto').textContent"), /cancelado/);
  assert.match(await browser.avaliar("document.getElementById('retorno-catalogo').textContent"), /indisponível/);
  await browser.avaliar("document.querySelector('[data-acao=demonstracao]').click()");
  assert.equal(await browser.avaliar("document.body.hasAttribute('data-catalogo')"), false);
  await browser.enviar('Emulation.setTouchEmulationEnabled', { enabled: true });
  await browser.enviar('Emulation.setEmulatedMedia', { features: [{ name:'prefers-reduced-motion', value:'reduce' }] });
  await browser.avaliar("document.querySelector('.ix-app [data-acao=conversas]').click();document.querySelector('.ix-conversa-nome').click();selecionarModo('automatico');document.activeElement.blur();esconderDica()");
  assert.equal(await browser.avaliar("getComputedStyle(document.querySelector('[data-painel-modo=automatico] .ix-resposta-acoes')).opacity"), '1');
  await browser.capturar(join(pasta, 'toque-escuro-390.png'));
  assert.deepEqual(browser.erros, []);
  assert.deepEqual(browser.externas, []);
  for (const comparacao of comparacoes) {
    await browser.tamanho(comparacao.largura * 2, comparacao.altura);
    await browser.avaliar("document.documentElement.dataset.tema='claro';document.body.replaceChildren();document.body.style.margin='0';document.body.style.display='flex';document.body.style.overflow='hidden'");
    await browser.avaliar("(() => {for(const dados of ["+JSON.stringify(comparacao.original)+","+JSON.stringify(comparacao.atual)+"]){const imagem=document.createElement('img');imagem.src='data:image/png;base64,'+dados;imagem.style.width='"+comparacao.largura+"px';imagem.style.height='"+comparacao.altura+"px';document.body.append(imagem);}return Promise.all([...document.images].map(imagem=>imagem.decode()));})()");
    await browser.capturar(join(pasta, 'lado-a-lado-' + comparacao.modo + '-' + comparacao.tema + '-' + comparacao.largura + '.png'));
  }
  const geometria = referencias.map(referencia => {
    const atual = medidas.find(item => item.tema === referencia.tema && item.largura === referencia.largura && item.modo === referencia.modo);
    const deltas = { trilho: atual.trilho - referencia.trilho, esquerdaCampo: atual.editor.x - referencia.editor.x, topoCampo: atual.editor.y - referencia.editor.y, alturaCampo: atual.editor.height - referencia.editor.height };
    for (const valor of Object.values(deltas)) assert.ok(Math.abs(valor) < 0.25, 'Composição diferente do protótipo: ' + JSON.stringify({ referencia, deltas }));
    return { tema:referencia.tema, largura:referencia.largura, modo:referencia.modo, deltas };
  });
  const resultado = { geometria, cenarios: medidas.length, bytes: (await stat(arquivo)).size, medidas, referencias, contrastes, controlesPercorridos: controles.length, errosJavaScript: browser.erros, pedidosExternos: browser.externas, comparacoes: comparacoes.length, ordemComparacao:'protótipo à esquerda, reconstrução à direita', interacoes:'teclado, dicas, lateral/Esc/foco, modos, opções, envio seguro, cópia manual, preferência, revisão, exclusão confirmada, uso e catálogo passaram' };
  await writeFile(join(raiz,'relatorios/fila/03a-verificacao.json'),JSON.stringify(resultado,null,2));
  console.log(JSON.stringify({ cenarios: resultado.cenarios, bytes: resultado.bytes, controlesPercorridos: controles.length, menorContraste: Math.min(...contrastes.map(item=>item.menor)), errosJavaScript: browser.erros.length, pedidosExternos: browser.externas.length, comparacoes: resultado.comparacoes, prints:'relatorios/fila/prints/03a/' },null,2));
});

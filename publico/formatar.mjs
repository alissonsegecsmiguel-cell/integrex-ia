import { nodo, botao, copiar } from './ui.mjs';

function inline(destino, texto) {
  const padrao = /(\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\(([^\s)]+)\))/g;
  let inicio = 0;
  for (const item of texto.matchAll(padrao)) {
    destino.append(document.createTextNode(texto.slice(inicio, item.index)));
    if (item[2]) destino.append(nodo('strong', '', item[2]));
    else if (item[3]) destino.append(nodo('code', '', item[3]));
    else {
      let endereco;
      try { const url = new URL(item[5]); if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) endereco = url.href; } catch {}
      if (endereco) {
        const link = nodo('a', '', item[4] + ' (' + endereco + ')');
        link.href = endereco; link.target = '_blank'; link.rel = 'noopener noreferrer';
        destino.append(link);
      } else destino.append(document.createTextNode(item[0]));
    }
    inicio = item.index + item[0].length;
  }
  destino.append(document.createTextNode(texto.slice(inicio)));
}

export function formatar(texto) {
  const destino = nodo('div', 'ix-formatado');
  const linhas = String(texto).split(/\r?\n/);
  let indice = 0;
  while (indice < linhas.length) {
    const linha = linhas[indice];
    if (!linha.trim()) { indice++; continue; }
    if (/^```/.test(linha)) {
      const codigo = [];
      indice++;
      while (indice < linhas.length && !/^```/.test(linhas[indice])) codigo.push(linhas[indice++]);
      if (indice < linhas.length) indice++;
      const bloco = nodo('div', 'ix-bloco-codigo');
      const copiarCodigo = botao('Copiar código', 'copiar', () => copiar(codigo.join('\n')));
      bloco.append(copiarCodigo, nodo('pre', 'ix-codigo', codigo.join('\n')));
      destino.append(bloco); continue;
    }
    if (linha.includes('|') && /^\s*\|?\s*:?-{3,}/.test(linhas[indice + 1] ?? '')) {
      const area = nodo('div', 'ix-tabela-area');
      area.tabIndex = 0; area.setAttribute('aria-label', 'Tabela; role horizontalmente se necessário');
      const tabela = nodo('table');
      const celulas = valor => valor.trim().replace(/^\||\|$/g, '').split('|');
      const topo = nodo('tr');
      for (const valor of celulas(linha)) { const celula = nodo('th'); celula.scope = 'col'; inline(celula, valor.trim()); topo.append(celula); }
      const cabecalho = nodo('thead'); cabecalho.append(topo); tabela.append(cabecalho);
      const corpo = nodo('tbody'); indice += 2;
      while (indice < linhas.length && linhas[indice].includes('|') && linhas[indice].trim()) {
        const registro = nodo('tr');
        for (const valor of celulas(linhas[indice++])) { const celula = nodo('td'); inline(celula, valor.trim()); registro.append(celula); }
        corpo.append(registro);
      }
      tabela.append(corpo); area.append(tabela); destino.append(area); continue;
    }
    const titulo = /^(#{1,6})\s+(.+)$/.exec(linha);
    if (titulo) { const elemento = nodo('h' + Math.min(6, titulo[1].length + 1)); inline(elemento, titulo[2]); destino.append(elemento); indice++; continue; }
    if (/^\s*(?:[-*]|\d+\.)\s+/.test(linha)) {
      const lista = nodo(/^\s*\d/.test(linha) ? 'ol' : 'ul');
      while (indice < linhas.length && /^\s*(?:[-*]|\d+\.)\s+/.test(linhas[indice])) {
        const item = nodo('li'); inline(item, linhas[indice++].replace(/^\s*(?:[-*]|\d+\.)\s+/, '')); lista.append(item);
      }
      destino.append(lista); continue;
    }
    const paragrafo = nodo('p');
    const trechos = [linhas[indice++]];
    while (indice < linhas.length && linhas[indice].trim() && !/^(?:#{1,6}\s|```|\s*[-*]\s|\s*\d+\.\s)/.test(linhas[indice]) && !linhas[indice].includes('|')) trechos.push(linhas[indice++]);
    inline(paragrafo, trechos.join('\n')); destino.append(paragrafo);
  }
  return destino;
}

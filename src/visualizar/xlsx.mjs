// XLSX sem biblioteca: ZIP com XML, lido e escrito com node:zlib. Leitura simples (abas, valores, larguras e datas)
// e escrita simples (abas, cabeçalho em destaque, larguras, datas, dinheiro e fórmulas básicas de uma lista permitida).
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

export const limites = { arquivo: 20 * 1024 * 1024, descompactado: 200 * 1024 * 1024, linhas: 5000 };

// ---------- ZIP ----------
export function lerZip(buffer) {
  if (buffer.length > limites.arquivo) throw Object.assign(new Error('Planilha maior que 20 MB.'), { status: 413 });
  let fim = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65_557); i--) if (buffer.readUInt32LE(i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw Object.assign(new Error('Arquivo de planilha inválido.'), { status: 422 });
  const total = buffer.readUInt16LE(fim + 10);
  let posicao = buffer.readUInt32LE(fim + 16);
  const arquivos = new Map();
  let descompactado = 0;
  for (let n = 0; n < total; n++) {
    if (buffer.readUInt32LE(posicao) !== 0x02014b50) throw Object.assign(new Error('Arquivo de planilha inválido.'), { status: 422 });
    const metodo = buffer.readUInt16LE(posicao + 10);
    const compactado = buffer.readUInt32LE(posicao + 20);
    const tamanho = buffer.readUInt32LE(posicao + 24);
    const nomeTam = buffer.readUInt16LE(posicao + 28), extraTam = buffer.readUInt16LE(posicao + 30), comentarioTam = buffer.readUInt16LE(posicao + 32);
    const local = buffer.readUInt32LE(posicao + 42);
    const nome = buffer.toString('utf8', posicao + 46, posicao + 46 + nomeTam);
    descompactado += tamanho;
    if (descompactado > limites.descompactado) throw Object.assign(new Error('Planilha grande demais depois de descompactada.'), { status: 413 });
    const inicio = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const dados = buffer.subarray(inicio, inicio + compactado);
    arquivos.set(nome, () => metodo === 0 ? dados : inflateRawSync(dados, { maxOutputLength: Math.min(limites.descompactado, Math.max(tamanho, 1) * 2 + 1024) }));
    posicao += 46 + nomeTam + extraTam + comentarioTam;
  }
  return arquivos;
}

export function escreverZip(entradas) {
  const partes = []; const central = []; let posicao = 0;
  for (const [nome, conteudo] of entradas) {
    const dados = Buffer.from(conteudo); const compactado = deflateRawSync(dados); const nomeBuf = Buffer.from(nome);
    const cabecalho = Buffer.alloc(30);
    cabecalho.writeUInt32LE(0x04034b50, 0); cabecalho.writeUInt16LE(20, 4); cabecalho.writeUInt16LE(0x0800, 6); cabecalho.writeUInt16LE(8, 8);
    cabecalho.writeUInt32LE(crc32(dados), 14); cabecalho.writeUInt32LE(compactado.length, 18); cabecalho.writeUInt32LE(dados.length, 22); cabecalho.writeUInt16LE(nomeBuf.length, 26);
    const registro = Buffer.alloc(46);
    registro.writeUInt32LE(0x02014b50, 0); registro.writeUInt16LE(20, 4); registro.writeUInt16LE(20, 6); registro.writeUInt16LE(0x0800, 8); registro.writeUInt16LE(8, 10);
    registro.writeUInt32LE(crc32(dados), 16); registro.writeUInt32LE(compactado.length, 20); registro.writeUInt32LE(dados.length, 24); registro.writeUInt16LE(nomeBuf.length, 28); registro.writeUInt32LE(posicao, 42);
    partes.push(cabecalho, nomeBuf, compactado); central.push(registro, nomeBuf);
    posicao += 30 + nomeBuf.length + compactado.length;
  }
  const centralBuf = Buffer.concat(central);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(entradas.length, 8); fim.writeUInt16LE(entradas.length, 10); fim.writeUInt32LE(centralBuf.length, 12); fim.writeUInt32LE(posicao, 16);
  return Buffer.concat([...partes, centralBuf, fim]);
}

// ---------- leitura ----------
const desfazerXml = texto => texto.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');
const atributo = (tag, nome) => new RegExp('\\b' + nome + '="([^"]*)"').exec(tag)?.[1];
const coluna = referencia => { let numero = 0; for (const letra of /^[A-Z]+/.exec(referencia)[0]) numero = numero * 26 + letra.charCodeAt(0) - 64; return numero - 1; };
export const letraDaColuna = indice => { let texto = ''; for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) texto = String.fromCharCode(65 + ((n - 1) % 26)) + texto; return texto; };
const dataDoSerial = serial => { const data = new Date(Math.round((serial - 25569) * 86400 * 1000)); return data.toISOString().slice(0, 10).split('-').reverse().join('/'); };

export function lerXlsx(buffer) {
  const zip = lerZip(buffer);
  const texto = nome => { const leitor = zip.get(nome); return leitor ? leitor().toString('utf8') : null; };
  const livro = texto('xl/workbook.xml');
  if (!livro) throw Object.assign(new Error('Arquivo de planilha inválido.'), { status: 422 });
  const relacoes = Object.fromEntries([...(texto('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b[^>]*>/g)].map(item => [atributo(item[0], 'Id'), atributo(item[0], 'Target')]));
  const compartilhadas = [...(texto('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(item => desfazerXml([...item[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(parte => parte[1]).join('')));
  const estilos = texto('xl/styles.xml') ?? '';
  const formatosData = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
  const formatosMoeda = new Set([5, 6, 7, 8]);
  for (const item of estilos.matchAll(/<numFmt\b[^>]*>/g)) {
    const codigo = desfazerXml(atributo(item[0], 'formatCode') ?? '');
    if (/[dy]/i.test(codigo.replace(/"[^"]*"|\[[^\]]*\]/g, ''))) formatosData.add(Number(atributo(item[0], 'numFmtId')));
    else if (/R\$|\$|€/.test(codigo)) formatosMoeda.add(Number(atributo(item[0], 'numFmtId')));
  }
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(estilos)?.[1] ?? '';
  const formatoDoEstilo = [...xfs.matchAll(/<xf\b[^>]*\/?>/g)].map(item => Number(atributo(item[0], 'numFmtId') ?? 0));
  const estiloData = formatoDoEstilo.map(id => formatosData.has(id));
  const estiloMoeda = formatoDoEstilo.map(id => formatosMoeda.has(id));
  const avisos = new Set();
  if ([...zip.keys()].some(nome => /^xl\/(charts|drawings)\//.test(nome))) avisos.add('A planilha tem gráficos, que não aparecem aqui.');
  if ([...zip.keys()].some(nome => /vbaProject/i.test(nome))) avisos.add('A planilha tem macros, que não rodam aqui.');
  const abas = [];
  for (const item of livro.matchAll(/<sheet\b[^>]*\/?>/g)) {
    const nome = desfazerXml(atributo(item[0], 'name') ?? 'Aba');
    const alvo = relacoes[atributo(item[0], 'r:id')];
    const xml = alvo ? texto('xl/' + alvo.replace(/^\/?xl\//, '').replace(/^\//, '')) : null;
    if (!xml) continue;
    const linhas = []; let mais = false; let formulas = false;
    for (const linha of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      if (linhas.length >= limites.linhas) { mais = true; break; }
      const valores = [];
      for (const celula of linha[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const referencia = atributo(celula[1], 'r'); const tipo = atributo(celula[1], 't'); const estilo = Number(atributo(celula[1], 's') ?? 0);
        const interno = celula[2] ?? '';
        if (/<f[\s>]/.test(interno)) formulas = true;
        const bruto = /<v>([\s\S]*?)<\/v>/.exec(interno)?.[1];
        let valor = '';
        if (tipo === 's') valor = compartilhadas[Number(bruto)] ?? '';
        else if (tipo === 'inlineStr') valor = desfazerXml([...interno.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(parte => parte[1]).join(''));
        else if (tipo === 'b') valor = bruto === '1' ? 'VERDADEIRO' : 'FALSO';
        else if (bruto !== undefined) {
          const numero = Number(bruto);
          valor = !Number.isFinite(numero) ? desfazerXml(bruto) : estiloData[estilo] ? dataDoSerial(numero) : estiloMoeda[estilo] ? 'R$ ' + numero.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : numero.toLocaleString('pt-BR', { maximumFractionDigits: 10 });
        }
        valores[referencia ? coluna(referencia) : valores.length] = valor;
      }
      linhas.push(Array.from(valores, valor => valor ?? ''));
    }
    const larguras = [...xml.matchAll(/<col\b[^>]*\/?>/g)].map(col => ({ de: Number(atributo(col[0], 'min')) - 1, ate: Number(atributo(col[0], 'max')) - 1, largura: Number(atributo(col[0], 'width')) }));
    if (formulas) avisos.add('Fórmulas aparecem com o último valor salvo; não são calculadas aqui.');
    abas.push({ nome, linhas, larguras, mais });
  }
  return { abas, avisos: [...avisos] };
}

// ---------- escrita ----------
const xml = texto => String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const serialDaData = (dia, mes, ano) => (Date.UTC(ano, mes - 1, dia) / 86400000) + 25569;
const funcoes = { SOMA: 'SUM', SUM: 'SUM', 'MÉDIA': 'AVERAGE', MEDIA: 'AVERAGE', AVERAGE: 'AVERAGE', 'CONT.NÚM': 'COUNT', 'CONT.NUM': 'COUNT', CONTAR: 'COUNT', COUNT: 'COUNT' };

// Fórmula permitida: soma, média, contagem e as quatro operações entre referências e números.
export function traduzirFormula(texto) {
  let corpo = String(texto).slice(1).trim().toUpperCase().replace(/;/g, ',');
  corpo = corpo.replace(/([A-ZÁÉÍÓÚÂÊÔÃÕÇ.]+)\s*\(/g, (m, nome) => { const traduzida = funcoes[nome]; if (!traduzida) throw Object.assign(new Error('Fórmula não permitida: ' + nome + '. Use soma, média, contagem e as quatro operações.'), { status: 400 }); return traduzida + '('; });
  if (!/^(?:[A-Z]{1,3}[0-9]{1,6}(?::[A-Z]{1,3}[0-9]{1,6})?|[0-9]+(?:\.[0-9]+)?|SUM|AVERAGE|COUNT|[-+*/(),\s])+$/.test(corpo)) throw Object.assign(new Error('Fórmula não permitida: ' + texto), { status: 400 });
  return corpo;
}

function valorDaCelula(texto) {
  const valor = String(texto ?? '').trim();
  if (!valor) return { tipo: 'vazio' };
  if (valor.startsWith('=')) return { tipo: 'formula', formula: traduzirFormula(valor) };
  const data = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(valor);
  if (data) return { tipo: 'data', numero: serialDaData(Number(data[1]), Number(data[2]), Number(data[3])) };
  const dinheiro = /^(-)?R\$\s*([\d.]+(?:,\d{1,2})?)$/.exec(valor);
  if (dinheiro) return { tipo: 'dinheiro', numero: Number((dinheiro[1] ?? '') + dinheiro[2].replace(/\./g, '').replace(',', '.')) };
  if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(valor)) return { tipo: 'numero', numero: Number(valor.replace(/\./g, '').replace(',', '.')) };
  return { tipo: 'texto', texto: valor };
}

// Formato fixo da IA: "--- ABA: nome ---" seguido de linhas separadas por ponto e vírgula; a primeira linha é o cabeçalho.
export function lerAbasDoTexto(texto) {
  const abas = []; let atual = null;
  for (const linha of String(texto).split(/\r?\n/)) {
    const aba = /^---\s*ABA:\s*(.+?)\s*---$/i.exec(linha.trim());
    if (aba) { atual = { nome: aba[1].slice(0, 31).replace(/[\\/?*[\]:]/g, ' '), linhas: [] }; abas.push(atual); continue; }
    if (!linha.trim()) continue;
    if (!atual) { atual = { nome: 'Planilha', linhas: [] }; abas.push(atual); }
    atual.linhas.push(linha.split(';'));
  }
  if (!abas.length || abas.every(aba => !aba.linhas.length)) throw Object.assign(new Error('A planilha veio vazia.'), { status: 400 });
  return abas.slice(0, 20);
}

export function escreverXlsx(abas) {
  const folhas = abas.map((aba, indiceAba) => {
    const larguras = [];
    const linhasXml = aba.linhas.slice(0, 50_000).map((linha, indiceLinha) => '<row r="' + (indiceLinha + 1) + '">' + linha.map((celula, indiceColuna) => {
      const referencia = letraDaColuna(indiceColuna) + (indiceLinha + 1);
      const valor = valorDaCelula(celula);
      larguras[indiceColuna] = Math.min(60, Math.max(larguras[indiceColuna] ?? 8, String(celula ?? '').trim().length + 2));
      const cabecalho = indiceLinha === 0;
      if (valor.tipo === 'vazio') return '';
      if (valor.tipo === 'texto' || cabecalho) return '<c r="' + referencia + '" t="inlineStr"' + (cabecalho ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xml(String(celula).trim()) + '</t></is></c>';
      if (valor.tipo === 'formula') return '<c r="' + referencia + '"><f>' + xml(valor.formula) + '</f></c>';
      return '<c r="' + referencia + '"' + (valor.tipo === 'data' ? ' s="2"' : valor.tipo === 'dinheiro' ? ' s="3"' : '') + '><v>' + valor.numero + '</v></c>';
    }).join('') + '</row>').join('');
    const colunas = larguras.length ? '<cols>' + larguras.map((largura, indice) => '<col min="' + (indice + 1) + '" max="' + (indice + 1) + '" width="' + largura + '" customWidth="1"/>').join('') + '</cols>' : '';
    return ['xl/worksheets/sheet' + (indiceAba + 1) + '.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + colunas + '<sheetData>' + linhasXml + '</sheetData></worksheet>'];
  });
  const entradas = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + abas.map((aba, indice) => '<Override PartName="/xl/worksheets/sheet' + (indice + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + abas.map((aba, indice) => '<sheet name="' + xml(aba.nome) + '" sheetId="' + (indice + 1) + '" r:id="rId' + (indice + 1) + '"/>').join('') + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + abas.map((aba, indice) => '<Relationship Id="rId' + (indice + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (indice + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (abas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>'],
    ...folhas
  ];
  return escreverZip(entradas);
}

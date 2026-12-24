// Interpreta mensagens lidas por IMAP: cabeçalhos codificados, acentos, texto ou HTML, sem carregar imagem, link ou anexo.
import { createHash } from 'node:crypto';

const decodificar = (bytes, conjunto = 'utf-8') => { try { return new TextDecoder(/^(utf-?8|iso-8859-1|latin1|windows-125[0-9]|us-ascii)$/i.test(conjunto) ? conjunto.replace(/^latin1$/i, 'iso-8859-1') : 'utf-8', { fatal: false }).decode(bytes); } catch { return Buffer.from(bytes).toString('latin1'); } };
const quotedPrintable = texto => { const bytes = []; const limpo = texto.replace(/=\r?\n/g, ''); for (let i = 0; i < limpo.length; i++) { if (limpo[i] === '=' && /^[0-9A-F]{2}$/i.test(limpo.slice(i + 1, i + 3))) { bytes.push(parseInt(limpo.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(limpo.charCodeAt(i) & 0xff); } return Buffer.from(bytes); };

// Palavras codificadas do cabeçalho (=?utf-8?B?...?= e =?iso-8859-1?Q?...?=).
export function decodificarCabecalho(valor) {
  return String(valor ?? '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (m, conjunto, tipo, conteudo) => {
    try { return decodificar(tipo.toUpperCase() === 'B' ? Buffer.from(conteudo, 'base64') : quotedPrintable(conteudo.replace(/_/g, ' ')), conjunto); } catch { return m; }
  }).replace(/\s+/g, ' ').trim();
}

export function lerCabecalhos(bruto) {
  const campos = {};
  for (const linha of String(bruto).replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const separador = linha.indexOf(':');
    if (separador < 1) continue;
    const nome = linha.slice(0, separador).trim().toLowerCase();
    campos[nome] = campos[nome] ? campos[nome] + ', ' + linha.slice(separador + 1).trim() : linha.slice(separador + 1).trim();
  }
  return campos;
}

export const enderecos = valor => [...String(valor ?? '').matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map(item => item[0].toLowerCase());

function htmlParaTexto(html) {
  return html.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n) || 32));
}

// Texto legível do começo do corpo: escolhe a parte text/plain (ou HTML convertido) de um multipart, decodifica e limpa.
export function textoDoCorpo(corpo, cabecalhos) {
  let tipo = cabecalhos['content-type'] ?? 'text/plain';
  let codificacao = cabecalhos['content-transfer-encoding'] ?? '7bit';
  let bruto = Buffer.isBuffer(corpo) ? corpo.toString('latin1') : String(corpo ?? '');
  const fronteira = /boundary="?([^";\s]+)"?/i.exec(tipo)?.[1];
  if (fronteira) {
    const partes = bruto.split('--' + fronteira).slice(1).map(parte => { const divisa = parte.search(/\r?\n\r?\n/); const cab = lerCabecalhos(parte.slice(0, divisa)); return { cab, conteudo: parte.slice(divisa).replace(/^\r?\n\r?\n/, '') }; }).filter(parte => parte.cab['content-type'] || parte.conteudo.trim());
    const escolhida = partes.find(parte => /text\/plain/i.test(parte.cab['content-type'] ?? 'text/plain')) ?? partes.find(parte => /text\/html/i.test(parte.cab['content-type'] ?? '')) ?? partes.find(parte => /multipart/i.test(parte.cab['content-type'] ?? ''));
    if (!escolhida) return '';
    if (/multipart/i.test(escolhida.cab['content-type'] ?? '')) return textoDoCorpo(escolhida.conteudo, escolhida.cab);
    tipo = escolhida.cab['content-type'] ?? 'text/plain'; codificacao = escolhida.cab['content-transfer-encoding'] ?? '7bit'; bruto = escolhida.conteudo;
  }
  const conjunto = /charset="?([^";\s]+)"?/i.exec(tipo)?.[1] ?? 'utf-8';
  let bytes;
  try { bytes = /base64/i.test(codificacao) ? Buffer.from(bruto.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64') : /quoted-printable/i.test(codificacao) ? quotedPrintable(bruto) : Buffer.from(bruto, 'latin1'); } catch { bytes = Buffer.from(bruto, 'latin1'); }
  let texto = decodificar(bytes, conjunto);
  if (/text\/html/i.test(tipo) || /<html|<body|<div|<p[\s>]/i.test(texto.slice(0, 500))) texto = htmlParaTexto(texto);
  return texto.replace(/\s+/g, ' ').trim();
}

// O que vai para a IA: links viram [link] e saem códigos, senhas e números longos. No máximo 300 caracteres.
export function limparParaIa(texto, limite = 300) {
  return String(texto).replace(/https?:\/\/\S+|www\.\S+/gi, '[link]').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[e-mail]')
    .replace(/\b(c[oó]digo|code|senha|password|token|pin)\b\s*[:é]?\s*\S+/gi, '$1 [retirado]').replace(/\b\d[\d .-]{4,}\d\b/g, '[número]').replace(/\b[A-Z0-9]{6,}\b/g, palavra => /\d/.test(palavra) ? '[código]' : palavra)
    .slice(0, limite).trim();
}

// Propaganda e newsletter pelos cabeçalhos, sem IA.
export function ehPropaganda(cabecalhos) { return Boolean(cabecalhos['list-unsubscribe'] || cabecalhos['list-id'] || /bulk|list|junk/i.test(cabecalhos.precedence ?? '') || /auto-generated|auto-replied/i.test(cabecalhos['auto-submitted'] ?? '')); }

// Conta de origem: o endereço original aparece em X-Forwarded-For/To, Delivered-To ou To. Sem combinação: não identificada.
export function contaDeOrigem(cabecalhos, contas) {
  const candidatos = ['x-forwarded-for', 'x-forwarded-to', 'x-original-to', 'delivered-to', 'to', 'cc'].flatMap(campo => enderecos(cabecalhos[campo]));
  return contas.find(conta => candidatos.includes(String(conta.endereco).toLowerCase()))?.nome ?? 'conta não identificada';
}

export function interpretar(bruta, contas = []) {
  const cabecalhos = lerCabecalhos(bruta.cabecalho);
  const remetente = decodificarCabecalho(cabecalhos.from ?? '');
  const idMensagem = (cabecalhos['message-id'] ?? '').replace(/[<>\s]/g, '');
  return {
    id: createHash('sha256').update(idMensagem || String(bruta.uid)).digest('hex').slice(0, 16),
    uid: bruta.uid, idMensagem,
    remetente: remetente.replace(/<[^>]*>/, '').replace(/"/g, '').trim() || enderecos(remetente)[0] || 'remetente desconhecido',
    enderecoRemetente: enderecos(remetente)[0] ?? '',
    assunto: decodificarCabecalho(cabecalhos.subject ?? '(sem assunto)'),
    data: Number.isFinite(Date.parse(cabecalhos.date)) ? new Date(cabecalhos.date).toISOString() : null,
    conta: contaDeOrigem(cabecalhos, contas),
    propaganda: ehPropaganda(cabecalhos),
    trecho: limparParaIa(textoDoCorpo(bruta.texto, cabecalhos))
  };
}

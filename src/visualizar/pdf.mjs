// PDF a partir de HTML simples: modelo do projeto (A4, margens, quebras de página, sem data nem endereço no rodapé)
// e impressão pelo Edge sem janela, sem internet.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { comPastaVazia } from '../conectores/comum.mjs';
import { comNavegador } from '../../scripts/apoio/navegador.mjs';

// Conteúdo da IA é texto não confiável: sai script, evento, iframe, objeto e qualquer endereço externo.
export function limparHtml(html) {
  return String(html)
    .replace(/<(script|style|iframe|object|embed|form)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|iframe|object|embed|link|meta|base|form)\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(src|href)\s*=\s*("|')\s*(https?:|javascript:|file:)[^"']*\2/gi, '');
}

export function modeloPdf(html, titulo = 'Documento') {
  const corpo = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' + String(titulo).replace(/[<>&"]/g, '') + '</title><style>'
    + '@page { size: A4; margin: 20mm 18mm 22mm; }'
    + 'body { margin: 0; color: #1d2126; font: 11pt/1.55 "Segoe UI", system-ui, sans-serif; }'
    + 'h1 { margin: 0 0 8mm; font-size: 20pt; line-height: 1.2; } h2 { margin: 8mm 0 3mm; font-size: 14pt; break-after: avoid; } h3 { font-size: 12pt; break-after: avoid; }'
    + 'p, li { orphans: 3; widows: 3; } table { width: 100%; border-collapse: collapse; margin: 4mm 0; break-inside: auto; } tr { break-inside: avoid; }'
    + 'th, td { border: 0.3mm solid #8a8f95; padding: 1.5mm 2mm; text-align: left; vertical-align: top; } th { background: #eef0f2; }'
    + 'img { max-width: 100%; } .quebra { break-before: page; }'
    + '</style></head><body>' + limparHtml(corpo) + '</body></html>';
}

export async function gerarPdf(html, titulo) {
  return comPastaVazia(async pasta => {
    const arquivo = join(pasta, 'documento.html');
    await writeFile(arquivo, modeloPdf(html, titulo));
    return comNavegador(async navegador => {
      await navegador.abrir(arquivo);
      const resultado = await navegador.enviar('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
      return Buffer.from(resultado.data, 'base64');
    });
  });
}

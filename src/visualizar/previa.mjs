// Prévia de arquivos no painel. Cada prévia tem um código aleatório, vale só para aquele arquivo ou pasta e expira ao fechar.
// Página e site ficam isolados: CSP com sandbox (sem allow-same-origin), sem conexões e, por padrão, sem internet.
import { randomBytes } from 'node:crypto';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, sep } from 'node:path';

const tipos = { html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', txt: 'text/plain', md: 'text/plain', csv: 'text/plain', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', pdf: 'application/pdf', woff2: 'font/woff2', woff: 'font/woff', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const proibido = parte => /^\.env(\..*)?$/i.test(parte) || parte === '.git' || /\.(pem|key|p12|pfx)$/i.test(parte) || /^id_(rsa|ed25519)/i.test(parte) || parte === '..' || parte === '.';
const dentro = (base, alvo) => { const caminho = relative(base.toLowerCase(), alvo.toLowerCase()); return caminho === '' || (!!caminho && !caminho.startsWith('..') && !isAbsolute(caminho)); };

export function tipoDeVisualizacao(nome) {
  const extensao = extname(nome).slice(1).toLowerCase();
  if (['html', 'htm'].includes(extensao)) return 'site';
  if (extensao === 'pdf') return 'pdf';
  if (extensao === 'csv') return 'csv';
  if (extensao === 'xlsx') return 'planilha';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extensao)) return 'imagem';
  if (['md', 'markdown'].includes(extensao)) return 'markdown';
  if (['txt', 'json', 'js', 'mjs', 'css', 'ts', 'py', 'xml', 'yml', 'yaml', 'log'].includes(extensao)) return 'texto';
  return 'outro';
}

export function usaInternet(html) { return /\b(?:src|href)\s*=\s*["']?https?:\/\/|url\(\s*["']?https?:\/\/|@import\s+["']?https?:\/\//i.test(html); }

export function criarPrevias() {
  const previas = new Map();
  return {
    async criar(raiz, arquivo) {
      const raizReal = await realpath(raiz);
      const token = randomBytes(18).toString('base64url');
      previas.set(token, { raiz: raizReal, arquivo, internet: false, criadaEm: Date.now() });
      return token;
    },
    fechar(token) { return previas.delete(token); },
    liberarInternet(token) { const previa = previas.get(token); if (!previa) return false; previa.internet = true; return true; },
    obter(token) { return previas.get(token) ?? null; },
    // Caminho dentro da prévia: segmentos conferidos, caminho real dentro da raiz, nunca .env, .git ou chave.
    async caminho(token, relativo) {
      const previa = previas.get(token);
      if (!previa) throw Object.assign(new Error('Prévia fechada. Abra o arquivo de novo.'), { status: 404 });
      const partes = (relativo || previa.arquivo).split('/').filter(Boolean).map(parte => { try { return decodeURIComponent(parte); } catch { return '..'; } });
      if (!partes.length || partes.some(parte => proibido(parte) || /[\\:*?"<>|\u0000-\u001f]/.test(parte))) throw Object.assign(new Error('Arquivo não permitido na prévia.'), { status: 403 });
      let real;
      try { real = await realpath(join(previa.raiz, ...partes)); } catch { throw Object.assign(new Error('Arquivo não encontrado. Ele pode ter sido apagado ou movido.'), { status: 404 }); }
      if (!dentro(previa.raiz, real) || real.split(sep).some(proibido)) throw Object.assign(new Error('Arquivo fora da prévia.'), { status: 403 });
      if (!(await stat(real)).isFile()) throw Object.assign(new Error('Arquivo não encontrado.'), { status: 404 });
      return { real, previa };
    },
    // Resposta da rota /previa/<código>/<caminho>: só GET, cabeçalhos de isolamento por tipo.
    async servir(token, relativo, resposta) {
      const { real, previa } = await this.caminho(token, relativo);
      const extensao = extname(real).slice(1).toLowerCase();
      const tipo = tipos[extensao] ?? 'application/octet-stream';
      const fora = previa.internet ? ' https:' : '';
      const politica = extensao === 'pdf' ? "default-src 'none'; frame-ancestors 'self'"
        : `sandbox allow-scripts; default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'${fora}; img-src 'self' data: blob:${fora}; font-src 'self' data:${fora}; media-src 'self' data: blob:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; base-uri 'none'; navigate-to 'none'`;
      resposta.setHeader('Content-Security-Policy', politica);
      resposta.setHeader('X-Frame-Options', 'SAMEORIGIN');
      resposta.setHeader('X-Content-Type-Options', 'nosniff');
      resposta.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      resposta.setHeader('Cache-Control', 'no-store');
      resposta.writeHead(200, { 'content-type': tipo + (/^text\/|json|svg/.test(tipo) ? '; charset=utf-8' : ''), ...(['html', 'htm', 'svg'].includes(extensao) ? {} : { 'content-disposition': 'inline' }) });
      resposta.end(await readFile(real));
    }
  };
}

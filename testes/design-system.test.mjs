import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ler = async caminho => (await readFile(new URL(caminho, import.meta.url), 'utf8')).replace(/\r\n/g, '\n').trim();
const tokens = await ler('../publico/design-system/tokens.css');
const componentes = await ler('../publico/design-system/componentes.css');
const catalogo = await ler('../docs/catalogo/design-system__integrex-ia.html');

function luminancia(hexadecimal) {
  const canais = hexadecimal.slice(1).match(/../g).map(canal => parseInt(canal, 16) / 255).map(canal => canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4);
  return canais.reduce((soma, canal, indice) => soma + canal * [0.2126, 0.7152, 0.0722][indice], 0);
}

function contraste(primeira, segunda) {
  const valores = [luminancia(primeira), luminancia(segunda)].sort((anterior, atual) => atual - anterior);
  return (valores[0] + 0.05) / (valores[1] + 0.05);
}

test('Design system mantém contraste AA nos dois temas, inclusive seis IAs, controles e foco', () => {
  for (const tema of ['claro', 'escuro']) {
    const bloco = tokens.match(new RegExp(`\\[data-tema="${tema}"\\]\\s*\\{([\\s\\S]*?)\\}`))[1];
    const cores = Object.fromEntries([...bloco.matchAll(/--ix-([\w-]+):\s*(#[\da-f]{6});/g)].map(([, nome, valor]) => [nome, valor]));
    for (const fundo of ['fundo', 'superficie', 'superficie-suave']) {
      for (const texto of ['texto', 'texto-secundario', 'acao', ...Array.from({ length: 6 }, (_, indice) => `ia-${indice + 1}`)]) assert.ok(contraste(cores[texto], cores[fundo]) >= 4.5, `${tema}: ${texto} sobre ${fundo}`);
      assert.ok(contraste(cores['linha-forte'], cores[fundo]) >= 3, `${tema}: controle sobre ${fundo}`);
      assert.ok(contraste(cores.foco, cores[fundo]) >= 3, `${tema}: foco sobre ${fundo}`);
    }
    for (const estado of ['aviso', 'erro', 'sucesso']) assert.ok(contraste(cores[estado], cores[`${estado}-fundo`]) >= 4.5, `${tema}: ${estado}`);
    assert.ok(contraste(cores['sobre-acao'], cores.acao) >= 4.5);
    assert.ok(contraste(cores['sobre-acao'], cores['acao-hover']) >= 4.5);
  }
});

test('Catálogo é único, autossuficiente, leve e preserva os estilos de referência', () => {
  assert.equal(catalogo.match(/<style id="ix-tokens">([\s\S]*?)<\/style>/)[1].trim(), tokens);
  assert.equal(catalogo.match(/<style id="ix-componentes">([\s\S]*?)<\/style>/)[1].trim(), componentes);
  assert.ok(Buffer.byteLength(catalogo) <= 100_000);
  assert.doesNotMatch(catalogo, /<link\b|<script[^>]*\bsrc=|@import|@font-face|innerHTML|setInterval\s*\(/i);
  assert.equal((catalogo.match(/data-painel-modo=/g) ?? []).length >= 5, true);
  assert.match(catalogo, /connect-src 'none'/);
});

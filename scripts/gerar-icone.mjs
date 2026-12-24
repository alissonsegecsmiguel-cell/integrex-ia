// Gera publico/integrex.ico (16, 32, 48 e 256 px) sem bibliotecas: desenho por pixel, PNG com zlib e contêiner ICO.
import { writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const cores = { fundo: [29, 33, 38], anel: [133, 139, 145], arco: [127, 203, 211], simbolo: [211, 165, 220] };

// Cor de um ponto (u, v de 0 a 1): quadrado arredondado grafite, anel de uso com arco e losango ao centro.
function amostra(u, v) {
  const x = u - 0.5, y = v - 0.5;
  const raio = 0.2, meio = 0.5 - raio;
  const qx = Math.max(Math.abs(x) - meio, 0), qy = Math.max(Math.abs(y) - meio, 0);
  if (Math.hypot(qx, qy) > raio) return null;
  const distancia = Math.hypot(x, y);
  if (Math.abs(x) + Math.abs(y) < 0.13) return cores.simbolo;
  if (Math.abs(distancia - 0.3) < 0.045) {
    const angulo = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
    return angulo < Math.PI * 1.5 ? cores.arco : cores.anel;
  }
  return cores.fundo;
}

function desenhar(tamanho) {
  const passos = 4;
  const linhas = Buffer.alloc(tamanho * (tamanho * 4 + 1));
  for (let py = 0; py < tamanho; py++) {
    linhas[py * (tamanho * 4 + 1)] = 0;
    for (let px = 0; px < tamanho; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < passos; sy++) for (let sx = 0; sx < passos; sx++) {
        const cor = amostra((px + (sx + 0.5) / passos) / tamanho, (py + (sy + 0.5) / passos) / tamanho);
        if (cor) { r += cor[0]; g += cor[1]; b += cor[2]; a++; }
      }
      const posicao = py * (tamanho * 4 + 1) + 1 + px * 4;
      if (a) { linhas[posicao] = Math.round(r / a); linhas[posicao + 1] = Math.round(g / a); linhas[posicao + 2] = Math.round(b / a); }
      linhas[posicao + 3] = Math.round(255 * a / (passos * passos));
    }
  }
  const bloco = (tipo, dados) => {
    const cabecalho = Buffer.alloc(8); cabecalho.writeUInt32BE(dados.length); cabecalho.write(tipo, 4, 'ascii');
    const verificacao = Buffer.alloc(4); verificacao.writeUInt32BE(crc32(Buffer.concat([cabecalho.subarray(4), dados])));
    return Buffer.concat([cabecalho, dados, verificacao]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(tamanho, 0); ihdr.writeUInt32BE(tamanho, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', deflateSync(linhas, { level: 9 })), bloco('IEND', Buffer.alloc(0))]);
}

export function gerarIcone(tamanhos = [16, 32, 48, 256]) {
  const imagens = tamanhos.map(desenhar);
  const cabecalho = Buffer.alloc(6); cabecalho.writeUInt16LE(1, 2); cabecalho.writeUInt16LE(imagens.length, 4);
  let posicao = 6 + 16 * imagens.length;
  const entradas = imagens.map((imagem, indice) => {
    const entrada = Buffer.alloc(16);
    entrada[0] = tamanhos[indice] % 256; entrada[1] = tamanhos[indice] % 256;
    entrada.writeUInt16LE(1, 4); entrada.writeUInt16LE(32, 6); entrada.writeUInt32LE(imagem.length, 8); entrada.writeUInt32LE(posicao, 12);
    posicao += imagem.length;
    return entrada;
  });
  return Buffer.concat([cabecalho, ...entradas, ...imagens]);
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  const destino = fileURLToPath(new URL('../publico/integrex.ico', import.meta.url));
  const icone = gerarIcone();
  await writeFile(destino, icone);
  await writeFile(fileURLToPath(new URL('../relatorios/fila/prints/icone-256.png', import.meta.url)), desenhar(256)).catch(() => {});
  console.log(`Ícone gravado em publico/integrex.ico (${icone.length} bytes).`);
}

// Gera os ícones provisórios do site: um campo visto de cima, sem marca.
// Uso: node scripts/gerar-icones.mjs. Troque o desenho quando houver identidade visual.
import { writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const BACKGROUND = [27, 31, 35]; // --texto, em src/app/globals.css
const LINE = [255, 255, 255];
const SAMPLES = 4;

/** Verdadeiro se o ponto, de 0 a 1, faz parte das linhas do campo. */
function isLine(x, y) {
  const width = 0.034;
  // O campo é simétrico: basta olhar a distância até o centro.
  const [dx, dy] = [Math.abs(x - 0.5), Math.abs(y - 0.5)];
  if (dx > 0.32 || dy > 0.22) return false;
  const border = dx > 0.32 - width || dy > 0.22 - width;
  const middle = dx < width / 2;
  const circle = Math.abs(Math.hypot(dx, dy) - 0.085) < width / 2;
  const box = dx > 0.215 && dy < 0.115 && (dx < 0.215 + width || dy > 0.115 - width);
  return border || middle || circle || box;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const result = Buffer.alloc(body.length + 8);
  result.writeUInt32BE(data.length, 0);
  body.copy(result, 4);
  result.writeUInt32BE(crc32(body), body.length + 4);
  return result;
}

function png(size) {
  const rows = Buffer.alloc((size * 4 + 1) * size);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      let hits = 0;
      for (let sample = 0; sample < SAMPLES ** 2; sample++) {
        const x = (column + ((sample % SAMPLES) + 0.5) / SAMPLES) / size;
        const y = (row + (Math.floor(sample / SAMPLES) + 0.5) / SAMPLES) / size;
        if (isLine(x, y)) hits++;
      }
      const share = hits / SAMPLES ** 2;
      const start = row * (size * 4 + 1) + 1 + column * 4;
      for (let channel = 0; channel < 3; channel++) {
        rows[start + channel] = Math.round(
          BACKGROUND[channel] * (1 - share) + LINE[channel] * share,
        );
      }
      rows[start + 3] = 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits por canal, RGBA (exigido pelo Next.js no .ico)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Um arquivo .ico pode guardar um PNG inteiro. */
function ico(size) {
  const image = png(size);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.set([size, size], 6);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(image.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, image]);
}

writeFileSync("public/icones/icone-192.png", png(192));
writeFileSync("public/icones/icone-512.png", png(512));
writeFileSync("src/app/apple-icon.png", png(180));
writeFileSync("src/app/favicon.ico", ico(48));

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { viewport } from "@/app/layout";

type Colors = Record<string, string>;

/** Lê as variáveis `--nome: light-dark(#claro, #escuro)` de um arquivo. */
function readColors(file: string): { light: Colors; dark: Colors } {
  const light: Colors = {};
  const dark: Colors = {};
  const pattern = /--([\w-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/g;
  for (const [, name, day, night] of readFileSync(file, "utf8").matchAll(pattern)) {
    light[name] = day;
    dark[name] = night;
  }
  return { light, dark };
}

function luminance(color: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(color.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste entre duas cores, pela fórmula da WCAG. */
function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const site = readColors("src/app/globals.css");

/** [frente, fundo, mínimo]: 4,5 para texto e 3 para contornos. */
const PAIRS: [string, string, number][] = [
  ...["fundo", "cartao", "marca-suave", "alerta-suave"].map(
    (back): [string, string, number] => ["texto", back, 4.5],
  ),
  ...["marca", "erro", "sucesso"].flatMap((front) =>
    ["fundo", "cartao", "marca-suave"].map((back): [string, string, number] => [front, back, 4.5]),
  ),
  ["sobre-marca", "marca", 4.5],
  ["sobre-capa", "capa", 4.5],
  ["alerta", "alerta-suave", 4.5],
  ["borda", "fundo", 3],
  ["borda", "cartao", 3],
];

describe("cores do site", () => {
  it("a conta do contraste confere com valores conhecidos", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });

  describe.each(["light", "dark"] as const)("tema %s", (theme) => {
    it.each(PAIRS)("%s sobre %s tem contraste de pelo menos %d", (front, back, minimum) => {
      expect(contrast(site[theme][front], site[theme][back])).toBeGreaterThanOrEqual(minimum);
    });
  });

  it("a barra do navegador usa a cor de fundo de cada tema", () => {
    const colors = (viewport.themeColor as { color: string }[]).map((entry) => entry.color);
    expect(colors).toEqual([site.light.fundo, site.dark.fundo]);
  });

  it("o aviso de falta de internet usa as mesmas cores", () => {
    const notice = readColors("public/sem-internet.html");
    expect(Object.keys(notice.light)).toEqual(["fundo", "texto", "marca", "sobre-marca"]);
    expect(site.light).toMatchObject(notice.light);
    expect(site.dark).toMatchObject(notice.dark);
  });
});

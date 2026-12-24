import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/app.webmanifest/route";
import RootLayout from "@/app/layout";
import { site } from "@/config/site";
import { config } from "@/proxy";

const PAGE = "/sem-internet.html";

describe("instalação do site", () => {
  it("usa o nome provisório e abre no próprio site", async () => {
    const response = GET();
    expect(response.headers.get("Content-Type")).toBe("application/manifest+json");
    expect(await response.json()).toMatchObject({
      name: site.name,
      start_url: "/time",
      scope: "/",
      display: "standalone",
    });
  });

  it("tem ícones nos tamanhos informados, inclusive para recorte", async () => {
    const { icons } = await GET().json();
    expect(icons).toHaveLength(4);
    for (const { src, sizes } of icons) {
      const file = readFileSync(`public${src}`);
      expect(file.subarray(1, 4).toString()).toBe("PNG");
      expect(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`).toBe(sizes);
    }
    for (const purpose of ["any", "maskable"]) {
      const sizes = icons.filter((icon: { purpose: string }) => icon.purpose === purpose);
      expect(sizes.map((icon: { sizes: string }) => icon.sizes)).toEqual(["192x192", "512x512"]);
    }
  });

  it("todas as páginas apontam para o manifesto, pedido com cookies", () => {
    const html = renderToStaticMarkup(<RootLayout>conteúdo</RootLayout>);
    expect(html).toMatch(/<link rel="manifest" href="\/app\.webmanifest" crossorigin="use-credentials"\/>/i);
  });

  it("os arquivos da instalação não dependem de login", () => {
    for (const path of ["/sw.js", PAGE, "/app.webmanifest"]) {
      expect(config.matcher).not.toContain(path);
    }
  });
});

type Handler = (event: Record<string, unknown>) => void;

/** Executa public/sw.js com um navegador de mentira. */
function loadWorker(network: () => Promise<unknown>) {
  const handlers: Record<string, Handler> = {};
  const stored = new Map<string, string[]>([["sem-internet-0", [PAGE]]]);
  const cache = (name: string) => ({
    add: async (request: { url: string }) => {
      stored.set(name, [...(stored.get(name) ?? []), request.url]);
    },
  });
  const fetch = vi.fn(network);
  const self = {
    addEventListener: (name: string, handler: Handler) => (handlers[name] = handler),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  // Só existe o que o arquivo pode usar: qualquer outra forma de guardar falha.
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self,
    fetch,
    Request: class {
      url: string;
      constructor(url: string) {
        this.url = url;
      }
    },
    Response: { error: () => "erro de rede" },
    caches: {
      open: async (name: string) => cache(name),
      keys: async () => [...stored.keys()],
      delete: async (name: string) => stored.delete(name),
      match: async (page: string) =>
        [...stored.values()].flat().includes(page) ? `guardada: ${page}` : undefined,
    },
  });
  return {
    fetch,
    stored,
    run: async (name: string, event: Record<string, unknown> = {}) => {
      let result: unknown = "não tratado";
      const keep = (value: unknown) => (result = value);
      handlers[name]({ ...event, waitUntil: keep, respondWith: keep });
      return await result;
    },
  };
}

describe("aviso de falta de internet", () => {
  const start = async (network: () => Promise<unknown>) => {
    const worker = loadWorker(network);
    await worker.run("install");
    await worker.run("activate");
    return worker;
  };
  const navigation = { request: { mode: "navigate", url: "/time" } };

  it("com internet, entrega a página da rede e não guarda nada dela", async () => {
    const worker = await start(async () => "página da rede");
    expect(await worker.run("fetch", navigation)).toBe("página da rede");
    expect([...worker.stored.values()]).toEqual([[PAGE]]);
  });

  it("sem internet, mostra o aviso no lugar da página", async () => {
    const worker = await start(async () => {
      throw new TypeError("sem rede");
    });
    expect(await worker.run("fetch", navigation)).toBe(`guardada: ${PAGE}`);
  });

  it("não interfere em dados, imagens nem envios em segundo plano", async () => {
    const worker = await start(async () => "rede");
    for (const mode of ["cors", "same-origin", "no-cors"]) {
      expect(await worker.run("fetch", { request: { mode, url: "/time" } })).toBe("não tratado");
    }
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it("apaga avisos de versões antigas", async () => {
    const worker = await start(async () => "rede");
    expect(worker.stored.has("sem-internet-0")).toBe(false);
  });

  it("o aviso não busca nada de fora e usa o nome do site", () => {
    const html = readFileSync(`public${PAGE}`, "utf8");
    expect(html).toContain(site.name);
    expect(html).not.toMatch(/<script|<img|<link|https?:/);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GameNav } from "@/components/game-nav";
import { config } from "@/proxy";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn<() => string | null>() }));
vi.mock("next/navigation", () => ({ usePathname }));

const PAGES = ["/time", "/pontos", "/ranking", "/ligas", "/perfil"];

describe("menu do jogo", () => {
  beforeEach(() => usePathname.mockReset());

  it.each(PAGES)("em %s, leva a todas as páginas e marca só a atual", (page) => {
    usePathname.mockReturnValue(page);
    const html = renderToStaticMarkup(<GameNav />);
    expect([...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1])).toEqual(PAGES);
    expect(html.match(/<a [^>]*aria-current="page"[^>]*>/g)).toEqual([
      expect.stringContaining(`href="${page}"`),
    ]);
  });

  it.each([null, "/", "/entrar", "/aceite", "/nova-senha", "/admin", "/admin/jogo", "/termos"])(
    "não aparece em %s",
    (page) => {
      usePathname.mockReturnValue(page);
      expect(renderToStaticMarkup(<GameNav />)).toBe("");
    },
  );

  it("só leva a páginas que pedem login", () => {
    for (const page of PAGES) expect(config.matcher).toContain(page);
  });
});

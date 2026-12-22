import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { config, proxy } from "@/proxy";

const request = () => new NextRequest("http://localhost:3000/perfil");
afterEach(() => vi.unstubAllEnvs());

it("desvia visitantes para o login", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "chave-de-teste");
  const response = await proxy(request());
  expect(response.headers.get("location")).toBe("http://localhost:3000/entrar");
});

it("não bloqueia o site quando as contas não estão configuradas", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  expect((await proxy(request())).headers.get("location")).toBeNull();
});

it("toda página que exige conta passa pelo desvio de visitantes", () => {
  const pages = (folder: string): string[] =>
    readdirSync(folder).flatMap((name) => {
      const path = `${folder}/${name}`;
      if (statSync(path).isDirectory()) return pages(path);
      return name === "page.tsx" && /require(User|Account|Admin)\(/.test(readFileSync(path, "utf8"))
        ? [folder.replace("src/app", "")]
        : [];
    });
  const found = pages("src/app");
  expect(found).toEqual(expect.arrayContaining(["/admin", "/admin/rodada", "/admin/jogo", "/admin/registro", "/seguranca", "/time"]));
  for (const page of found) {
    const covered = config.matcher.some((rule) =>
      rule.endsWith("/:path*") ? `${page}/`.startsWith(rule.slice(0, -6)) : rule === page,
    );
    expect(covered, page).toBe(true);
  }
});

import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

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

import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { securityHeaders } from "@/config/security-headers";

const values = (isDevelopment: boolean) =>
  Object.fromEntries(securityHeaders(isDevelopment).map(({ key, value }) => [key, value]));

describe("cabeçalhos de segurança", () => {
  it("valem para todas as páginas, sem informar a tecnologia do site", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers!();
    expect(rules.map((rule) => rule.source)).toEqual(["/:path*"]);
    // Fora do modo de desenvolvimento, valem as regras de produção.
    expect(rules[0].headers).toEqual(securityHeaders(false));
  });

  it.each([true, false])("impedem outro site de exibir o nosso (desenvolvimento: %s)", (dev) => {
    expect(values(dev)["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(values(dev)["X-Frame-Options"]).toBe("DENY");
  });

  it("em produção, exigem HTTPS e não aceitam eval nem endereços de fora", () => {
    const { "Content-Security-Policy": policy, "Strict-Transport-Security": https } = values(false);
    expect(https).toMatch(/^max-age=\d{8}$/);
    expect(policy).not.toMatch(/unsafe-eval|https?:|\*/);
    expect(values(true)["Strict-Transport-Security"]).toBeUndefined();
  });
});

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Renova a sessão antes das páginas que dependem dela e desvia visitantes. Não é a barreira de
 * segurança: cada página e ação confere o usuário, e o banco confere de novo.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const env = getSupabaseEnv();
  if (!env) return response;

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Impede que intermediários guardem a resposta com a sessão.
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (data) return response;

  const login = NextResponse.redirect(new URL("/entrar", request.url));
  // Uma sessão inválida também é apagada do navegador.
  for (const cookie of response.cookies.getAll()) login.cookies.set(cookie);
  return login;
}

export const config = {
  matcher: [
    "/perfil", "/aceite", "/nova-senha", "/seguranca", "/time", "/pontos", "/ranking", "/ligas",
    "/admin/:path*",
  ],
};

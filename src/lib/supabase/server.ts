import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "./database";
import { getSupabaseEnv } from "./env";

/** Cria um cliente por requisição, com a sessão do usuário atual. */
export async function createClient() {
  const cookieStore = await cookies();
  // A biblioteca consulta o relógio para validar a sessão; isso precisa
  // acontecer a cada requisição, nunca em uma página gerada antes.
  await io();
  const env = getSupabaseEnv();
  if (!env) throw new Error("Supabase não configurado");

  return createServerClient<Database>(env.url, env.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Páginas não gravam cookies; quem renova a sessão é o src/proxy.ts.
        }
      },
    },
  });
}

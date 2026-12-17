import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { confirmDestination } from "@/lib/account-validation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: readonly string[] = ["email", "recovery"];

/**
 * Recebe os links enviados por e-mail. `code` é o formato padrão do Supabase e
 * só funciona no navegador que fez o pedido; `token_hash` funciona em qualquer
 * um, mas exige modelos de e-mail personalizados.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") ?? "";
  let confirmed = false;

  if (getSupabaseEnv()) {
    const { auth } = await createClient();
    if (code) {
      confirmed = !(await auth.exchangeCodeForSession(code)).error;
    } else if (tokenHash && OTP_TYPES.includes(type)) {
      const { error } = await auth.verifyOtp({
        token_hash: tokenHash,
        type: type as EmailOtpType,
      });
      confirmed = !error;
    }
  }
  redirect(confirmed ? confirmDestination(params.get("destino")) : "/entrar?aviso=link");
}

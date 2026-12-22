"use server";

import { redirect } from "next/navigation";
import { requireAccount } from "@/lib/account";
import { authErrorMessage, readTotpCode } from "@/lib/account-validation";

export interface FactorState {
  message?: string;
  enrollment?: { factorId: string; qrCode: string; secret: string };
}

/** Começa o cadastro do autenticador. Só vale depois de confirmar um código. */
export async function startEnrollment(): Promise<FactorState> {
  const { supabase } = await requireAccount();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { message: authErrorMessage(listError.code) };
  if (factors.totp.length > 0) redirect("/seguranca");
  // Um cadastro abandonado no meio ocuparia o lugar do novo.
  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) return { message: authErrorMessage(error.code) };
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Aplicativo autenticador",
    issuer: "Projeto Fantasy",
  });
  if (error) return { message: authErrorMessage(error.code) };
  // O desenho vem sem codificação, e um # no meio dele quebraria a imagem.
  const svg = data.totp.qr_code.slice(data.totp.qr_code.indexOf("<svg"));
  return {
    enrollment: {
      factorId: data.id,
      qrCode: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
      secret: data.totp.secret,
    },
  };
}

/** Confere o código. No primeiro uso, conclui o cadastro do autenticador. */
export async function confirmCode(_: FactorState, form: FormData): Promise<FactorState> {
  const code = readTotpCode(form);
  if (code.error) return { message: code.error };
  const { supabase } = await requireAccount();
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { message: authErrorMessage(listError.code) };
  const wanted = form.get("factor");
  const factor =
    factors.totp[0] ?? factors.all.find((f) => f.factor_type === "totp" && f.id === wanted);
  if (!factor) return { message: authErrorMessage("mfa_factor_not_found") };
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: code.value,
  });
  if (error) return { message: authErrorMessage(error.code) };
  const { data: status } = await supabase.rpc("admin_status");
  redirect(status === "ok" ? "/admin" : "/seguranca");
}

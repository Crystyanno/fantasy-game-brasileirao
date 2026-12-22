export type FieldErrors = Partial<
  Record<"display_name" | "email" | "password" | "confirmation" | "accept", string>
>;

export interface FormState {
  message?: string;
  success?: boolean;
  errors?: FieldErrors;
  /** Valores devolvidos ao formulário. Nunca inclui senhas. */
  values?: { display_name?: string; email?: string };
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Mesma regra da restrição profiles_display_name_valid no banco. */
export function readDisplayName(form: FormData) {
  const value = text(form, "display_name").trim();
  const length = [...value].length;
  const valid = length >= 2 && length <= 40 && !/\p{Cc}/u.test(value);
  return {
    value,
    error: valid ? undefined : "Use de 2 a 40 caracteres.",
  };
}

export function readEmail(form: FormData) {
  const value = text(form, "email").trim();
  // Checagem simples; quem confirma o endereço é o e-mail de verificação.
  const valid = value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  return { value, error: valid ? undefined : "Informe um e-mail válido." };
}

export function readNewPassword(form: FormData) {
  const value = text(form, "password");
  // O algoritmo usado pelo Supabase considera no máximo 72 bytes.
  const bytes = new TextEncoder().encode(value).length;
  return {
    value,
    error:
      [...value].length < 8
        ? "Use pelo menos 8 caracteres."
        : bytes > 72
          ? "Use uma senha mais curta."
          : undefined,
    confirmationError:
      value === text(form, "confirmation")
        ? undefined
        : "As senhas não são iguais.",
  };
}

export function readDocumentIds(form: FormData): number[] {
  return form
    .getAll("document_id")
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0);
}

/** Mantém só os erros existentes; retorna nulo quando está tudo certo. */
export function collectErrors(errors: FieldErrors): FieldErrors | null {
  const found = Object.entries(errors).filter(([, message]) => message);
  return found.length > 0 ? Object.fromEntries(found) : null;
}

/** Traduz erros do Supabase Auth sem revelar se um e-mail tem conta. */
export function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "E-mail ou senha incorretos.";
    case "email_not_confirmed":
      return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
    case "weak_password":
      return "Essa senha é fraca ou já apareceu em vazamentos. Escolha outra.";
    case "same_password":
      return "A nova senha precisa ser diferente da atual.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
    case "signup_disabled":
      return "Os cadastros estão fechados no momento.";
    case "reauthentication_needed":
      return "Por segurança, peça um novo link em “Esqueci minha senha”.";
    case "insufficient_aal":
      return "Confirme antes o código do autenticador, na página Autenticador do seu perfil.";
    case "mfa_verification_failed":
    case "mfa_verification_rejected":
      return "Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.";
    case "mfa_challenge_expired":
      return "O tempo para confirmar acabou. Tente de novo com o código atual.";
    case "mfa_factor_not_found":
      return "Este cadastro não vale mais. Recarregue a página e comece de novo.";
    case "mfa_totp_enroll_not_enabled":
    case "mfa_totp_verify_not_enabled":
      return "O uso de autenticador está desligado no painel do Supabase.";
    default:
      return "Não foi possível concluir agora. Tente de novo em instantes.";
  }
}

/** Só estes destinos são aceitos depois de um link enviado por e-mail. */
export function confirmDestination(value: string | null): string {
  return value === "nova-senha" ? "/nova-senha" : "/perfil";
}

/** Código de 6 algarismos do autenticador; aceita espaços, como "123 456". */
export function readTotpCode(form: FormData): { value: string; error?: string } {
  const raw = form.get("code");
  const value = typeof raw === "string" ? raw.slice(0, 20).replace(/\s+/g, "") : "";
  return /^\d{6}$/.test(value)
    ? { value }
    : { value: "", error: "Digite os 6 números que aparecem no aplicativo." };
}

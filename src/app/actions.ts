"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccount, requireUser } from "@/lib/account";
import {
  authErrorMessage,
  collectErrors,
  readDisplayName,
  readDocumentIds,
  readEmail,
  readNewPassword,
  type FormState,
} from "@/lib/account-validation";
import { createClient } from "@/lib/supabase/server";

const confirmUrl = (destination: "perfil" | "nova-senha") => {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return new URL(`/auth/confirm?destino=${destination}`, origin).href;
};

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const name = readDisplayName(form);
  const email = readEmail(form);
  const password = readNewPassword(form);
  const values = { display_name: name.value, email: email.value };
  const errors = collectErrors({
    display_name: name.error,
    email: email.error,
    password: password.error,
    confirmation: password.confirmationError,
    accept: form.get("accept") ? undefined : "O aceite é necessário para criar a conta.",
  });
  if (errors) return { errors, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: email.value,
    password: password.value,
    options: {
      emailRedirectTo: confirmUrl("perfil"),
      data: {
        display_name: name.value,
        accepted_document_ids: readDocumentIds(form),
      },
    },
  });
  // Um e-mail já cadastrado recebe a mesma resposta de um novo.
  if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
    return { message: authErrorMessage(error.code), values };
  }
  return {
    success: true,
    message:
      "Enviamos um link de confirmação para o seu e-mail. Se você já tinha conta, entre ou recupere a senha.",
  };
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = readEmail(form);
  const password = form.get("password");
  const values = { email: email.value };
  const errors = collectErrors({
    email: email.error,
    password: password ? undefined : "Informe a senha.",
  });
  if (errors) return { errors, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.value,
    password: String(password),
  });
  if (error) return { message: authErrorMessage(error.code), values };
  redirect("/perfil");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/entrar");
}

export async function requestPasswordReset(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const email = readEmail(form);
  const values = { email: email.value };
  if (email.error) return { errors: { email: email.error }, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.value, {
    redirectTo: confirmUrl("nova-senha"),
  });
  if (error) return { message: authErrorMessage(error.code), values };
  return {
    success: true,
    message:
      "Se houver uma conta com esse e-mail, você receberá um link. Abra-o neste mesmo navegador.",
  };
}

export async function updatePassword(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const password = readNewPassword(form);
  const errors = collectErrors({
    password: password.error,
    confirmation: password.confirmationError,
  });
  if (errors) return { errors };

  const { supabase } = await requireUser();
  const { error } = await supabase.auth.updateUser({ password: password.value });
  if (error) return { message: authErrorMessage(error.code) };
  // Quem tinha a senha antiga perde o acesso nos outros aparelhos.
  await supabase.auth.signOut({ scope: "others" });
  return { success: true, message: "Senha alterada." };
}

export async function updateProfile(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const name = readDisplayName(form);
  const values = { display_name: name.value };
  if (name.error) return { errors: { display_name: name.error }, values };

  const { supabase, profile } = await requireAccount();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name.value })
    .eq("id", profile.id);
  if (error) return { message: authErrorMessage(undefined), values };
  refresh();
  return { success: true, message: "Nome salvo.", values };
}

export async function acceptDocuments(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  if (!form.get("accept")) {
    return { errors: { accept: "O aceite é necessário para continuar." } };
  }
  const { supabase } = await requireUser();
  const { error } = await supabase.from("legal_acceptances").upsert(
    readDocumentIds(form).map((document_id) => ({ document_id })),
    { onConflict: "user_id,document_id", ignoreDuplicates: true },
  );
  if (error) {
    return { message: "Os documentos mudaram. Recarregue a página e confira." };
  }
  redirect("/perfil");
}

import "server-only";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import type { Database } from "./supabase/database";
import { getSupabaseEnv } from "./supabase/env";
import { createClient } from "./supabase/server";

type Client = SupabaseClient<Database>;

/**
 * Confere a assinatura da sessão; sem usuário válido, vai para o login.
 *
 * Use o cliente devolvido no restante da requisição. Vários clientes poderiam
 * renovar a mesma sessão ao mesmo tempo, e o token de renovação só vale uma vez.
 */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/entrar");
  return {
    supabase,
    email: data.claims.email ?? "",
    /** A sessão já confirmou o código do autenticador. */
    hasSecondFactor: data.claims.aal === "aal2",
  };
}

async function fetchCurrentDocuments(supabase: Client) {
  const { data, error } = await supabase
    .from("current_legal_documents")
    .select("id, kind, version");
  if (error) throw error;
  return data;
}

/** Documentos em vigor para visitantes. Não lê nem renova a sessão. */
export async function getPublicDocuments() {
  await io();
  const env = getSupabaseEnv();
  if (!env) throw new Error("Supabase não configurado");
  return fetchCurrentDocuments(
    createPublicClient<Database>(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
}

async function fetchPendingDocuments(supabase: Client) {
  const { data: accepted, error } = await supabase
    .from("legal_acceptances")
    .select("document_id");
  if (error) throw error;
  const ids = new Set(accepted.map(({ document_id }) => document_id));
  const documents = await fetchCurrentDocuments(supabase);
  return documents.filter(({ id }) => !ids.has(id));
}

/** Documentos em vigor que o usuário atual ainda não aceitou. */
export async function getPendingDocuments() {
  const { supabase } = await requireUser();
  return fetchPendingDocuments(supabase);
}

/** Usuário que já aceitou os documentos em vigor, com o próprio perfil. */
export async function requireAccount() {
  const { supabase, email, hasSecondFactor } = await requireUser();
  const pending = await fetchPendingDocuments(supabase);
  if (pending.length > 0) redirect("/aceite");
  // A permissão por linha devolve somente o perfil do próprio usuário.
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .single();
  if (error) throw error;
  return { supabase, email, hasSecondFactor, profile: data };
}

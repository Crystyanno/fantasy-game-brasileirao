/**
 * Cabeçalhos de segurança de todas as respostas do site.
 *
 * O site não usa nada de outros endereços: o Supabase só é chamado pelo
 * servidor. Se isso mudar, a política abaixo precisa mudar junto.
 *
 * Scripts embutidos são aceitos porque as páginas têm partes geradas antes da
 * requisição (cacheComponents), e o Next.js não consegue assinar esses scripts
 * com um código por requisição. Scripts de outros endereços são recusados.
 */
export function securityHeaders(isDevelopment: boolean) {
  const policy = [
    "default-src 'self'",
    // O modo de desenvolvimento do React precisa de eval.
    `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = [
    { key: "Content-Security-Policy", value: policy },
    // Para navegadores antigos, que não conhecem frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Os links de confirmação têm um código no endereço; ele não sai do site.
    { key: "Referrer-Policy", value: "same-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ];
  if (!isDevelopment) {
    // Só vale em HTTPS; o navegador ignora em http://localhost.
    headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
  }
  return headers;
}

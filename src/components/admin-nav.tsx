import Link from "next/link";

export function AdminNav() {
  return (
    <nav aria-label="Administração">
      <p>
        <Link href="/admin">Rodadas</Link> · <Link href="/admin/registro">Registro de ações</Link> ·{" "}
        <Link href="/perfil">Perfil</Link>
      </p>
    </nav>
  );
}

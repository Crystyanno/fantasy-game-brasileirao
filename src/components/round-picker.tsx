/** Escolha de rodada por formulário simples, que funciona sem JavaScript. */
export function RoundPicker({
  action,
  rounds,
  current,
  extra,
}: {
  action: string;
  rounds: number[];
  current: number;
  /** Outros parâmetros do endereço que precisam continuar valendo. */
  extra?: Record<string, string>;
}) {
  return (
    <form action={action} className="escolha-rodada">
      {Object.entries(extra ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="campo">
        <label htmlFor="rodada">Rodada</label>
        <select id="rodada" name="rodada" defaultValue={current}>
          {rounds.map((number) => (
            <option key={number} value={number}>
              Rodada {number}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="secundario">
        Ver
      </button>
    </form>
  );
}

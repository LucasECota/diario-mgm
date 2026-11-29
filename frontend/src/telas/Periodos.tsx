import { useCallback, useEffect, useState } from 'react';
import { api, type Usuario } from '../api';
import { useAcao } from '../comum';

interface Periodo { bimestre: number; fechado: boolean }
interface Liberacao {
  id: number; solicitante: string; turma: string; ano: number; disciplina: string;
  bimestre: number; motivo: string; situacao: string;
}

export function Periodos({ usuario }: { usuario: Usuario }) {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const [pedidos, setPedidos] = useState<Liberacao[]>([]);
  const { executar, mensagem } = useAcao();
  const gestao = usuario.papel === 'gestao';

  const carregar = useCallback(() => executar(async () => {
    setPeriodos(await api('GET', `/historico/periodos/${ano}`));
    setPedidos(await api('GET', '/historico/liberacoes'));
  }), [ano, executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const agir = async (caminho: string, metodo: string, corpo: unknown) => {
    if (await executar(() => api(metodo, caminho, corpo))) await carregar();
  };

  return (
    <>
      <label>Ano letivo<input type="number" value={ano} onChange={(e) => setAno(Number(e.target.value))} /></label>
      {mensagem}
      <ul>
        {periodos.map((p) => (
          <li key={p.bimestre}>
            {p.bimestre}º bimestre: {p.fechado ? 'fechado' : 'aberto'}{' '}
            {gestao && (
              <button onClick={() => void agir('/historico/periodos', 'PUT', { ano, bimestre: p.bimestre, fechado: !p.fechado })}>
                {p.fechado ? 'Reabrir' : 'Fechar'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <h3>Pedidos de liberação</h3>
      <ul>
        {pedidos.map((l) => (
          <li key={l.id}>
            {l.solicitante} · {l.turma} ({l.ano}) · {l.disciplina} · {l.bimestre}º bim. · “{l.motivo}” · {l.situacao}{' '}
            {gestao && l.situacao === 'pendente' && (
              <>
                <button onClick={() => void agir(`/historico/liberacoes/${l.id}`, 'PATCH', { aprovar: true })}>Aprovar</button>
                <button onClick={() => void agir(`/historico/liberacoes/${l.id}`, 'PATCH', { aprovar: false })}>Recusar</button>
              </>
            )}
          </li>
        ))}
      </ul>
      {pedidos.length === 0 && <p>Nenhum pedido.</p>}
    </>
  );
}

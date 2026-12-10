import { useCallback, useEffect, useState } from 'react';
import { api, type Usuario } from '../api';
import { Selo, useAcao } from '../comum';
import { useFiltro } from '../filtro';
import { Icone } from '../icones';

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
  const filtro = useFiltro(pedidos, (l) => `${l.solicitante} ${l.turma} ${l.disciplina}`, 'Buscar por professor, turma ou disciplina');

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
      <label className="curto">Ano letivo<input type="number" value={ano} onChange={(e) => setAno(Number(e.target.value))} /></label>
      {mensagem}
      <ul className="lista">
        {periodos.map((p) => (
          <li key={p.bimestre}>
            <span>{p.bimestre}º bimestre</span>
            <Selo texto={p.fechado ? 'fechado' : 'aberto'} />
            {gestao && (
              <button className={`pequeno ${p.fechado ? 'positivo' : 'alerta'}`} onClick={() => {
                const pergunta = p.fechado ? 'Reabrir' : 'Fechar';
                if (window.confirm(`${pergunta} o ${p.bimestre}º bimestre de ${ano}?`)) void agir('/historico/periodos', 'PUT', { ano, bimestre: p.bimestre, fechado: !p.fechado });
              }}>
                <Icone nome={p.fechado ? 'reabrir' : 'fechar'} />{p.fechado ? 'Reabrir' : 'Fechar'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <h3>Pedidos de liberação</h3>
      {filtro.campo}
      {filtro.nadaEncontrado}
      <ul className="lista rolavel" tabIndex={0} aria-label="Pedidos de liberação">
        {filtro.filtrados.map((l) => (
          <li key={l.id}>
            <span>{l.solicitante} · {l.turma} ({l.ano}) · {l.disciplina} · {l.bimestre}º bim. · “{l.motivo}”</span>
            <Selo texto={l.situacao} />
            {gestao && l.situacao !== 'pendente' && (
              <button className="pequeno perigo" onClick={() => {
                const aviso = l.situacao === 'aprovada'
                  ? ' A liberação continua valendo até completar 48 horas da aprovação.' : '';
                if (window.confirm(`Remover este pedido da lista?${aviso}`)) {
                  void agir(`/historico/liberacoes/${l.id}/remover`, 'PATCH', {});
                }
              }}><Icone nome="remover" />Remover</button>
            )}
            {gestao && l.situacao === 'pendente' && (
              <>
                <button className="pequeno positivo" onClick={() => void agir(`/historico/liberacoes/${l.id}`, 'PATCH', { aprovar: true })}><Icone nome="aprovar" />Aprovar</button>
                <button className="pequeno perigo" onClick={() => void agir(`/historico/liberacoes/${l.id}`, 'PATCH', { aprovar: false })}><Icone nome="cancelar" />Recusar</button>
              </>
            )}
          </li>
        ))}
      </ul>
      {pedidos.length === 0 && <p className="vazio">Nenhum pedido.</p>}
    </>
  );
}

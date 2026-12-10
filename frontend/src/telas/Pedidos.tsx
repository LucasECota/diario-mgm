// Lista de pedidos de liberação. Clicar em um pedido abre o resumo; a coordenação aceita ou recusa por ali.
import { useState } from 'react';
import type { Usuario } from '../api';
import { Selo } from '../comum';
import { useFiltro } from '../filtro';
import { Icone } from '../icones';
import { dataHora, valorDaNota, type Liberacao } from '../liberacoes';

type Agir = (caminho: string, corpo: unknown, sucesso: string) => Promise<void>;

export function Pedidos({ usuario, pedidos, agir }: { usuario: Usuario; pedidos: Liberacao[]; agir: Agir }) {
  const [aberto, setAberto] = useState<number | null>(null);
  const gestao = usuario.papel === 'gestao';
  const filtro = useFiltro(pedidos, (l) => `${l.solicitante} ${l.aluno ?? ''} ${l.turma} ${l.disciplina}`,
    'Buscar por professor, aluno, turma ou disciplina');

  return (
    <>
      <h3>{gestao ? 'Pedidos de liberação' : 'Meus pedidos de liberação'}</h3>
      {pedidos.length > 0 && <p className="dica">Clique em um pedido para ver o resumo{gestao ? ', aceitar ou recusar' : ''}.</p>}
      {filtro.campo}
      {filtro.nadaEncontrado}
      <ul className="lista pedidos rolavel" tabIndex={0} aria-label="Pedidos de liberação">
        {filtro.filtrados.map((l) => (
          <li key={l.id}>
            <button type="button" className="abrir" aria-expanded={aberto === l.id}
              onClick={() => setAberto(aberto === l.id ? null : l.id)}>
              <span aria-hidden="true">{aberto === l.id ? '▾' : '▸'}</span>
              {gestao ? `${l.solicitante} · ` : ''}{l.aluno ? `${l.aluno} · ` : ''}{l.turma} ({l.ano}) · {l.disciplina} · {l.bimestre}º bim.
            </button>
            <Selo texto={l.situacao} />
            {gestao && l.situacao !== 'pendente' && (
              <button className="pequeno perigo" onClick={() => {
                const aviso = l.situacao === 'aprovada' && l.alunoId === null
                  ? ' A liberação continua valendo até completar 48 horas da aprovação.' : '';
                if (window.confirm(`Remover este pedido da lista?${aviso}`)) {
                  void agir(`/historico/liberacoes/${l.id}/remover`, {}, 'Pedido removido da lista.');
                }
              }}><Icone nome="remover" />Remover</button>
            )}
            {aberto === l.id && <Resumo pedido={l} gestao={gestao} agir={agir} />}
          </li>
        ))}
      </ul>
      {pedidos.length === 0 && <p className="vazio">Nenhum pedido.</p>}
    </>
  );
}

function Resumo({ pedido: l, gestao, agir }: { pedido: Liberacao; gestao: boolean; agir: Agir }) {
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const antigo = l.alunoId === null;
  const decidir = async (corpo: object, sucesso: string) => {
    setEnviando(true);
    await agir(`/notas/liberacoes/${l.id}`, corpo, sucesso);
    setEnviando(false);
  };

  return (
    <div className="resumo-pedido">
      <dl>
        <div><dt>Professor</dt><dd>{l.solicitante}</dd></div>
        {!antigo && <div><dt>Aluno</dt><dd>{l.aluno}</dd></div>}
        <div><dt>Turma</dt><dd>{l.turma} ({l.ano})</dd></div>
        <div><dt>Disciplina</dt><dd>{l.disciplina}</dd></div>
        <div><dt>Bimestre</dt><dd>{l.bimestre}º</dd></div>
        {!antigo && (
          <>
            <div><dt>{l.situacao === 'pendente' ? 'Nota atual → pedida' : 'Nota anterior → pedida'}</dt><dd>{valorDaNota(l.notaAnterior)} → {valorDaNota(l.nota)}</dd></div>
            <div><dt>Recuperação</dt><dd>{valorDaNota(l.recuperacaoAnterior)} → {valorDaNota(l.recuperacao)}</dd></div>
          </>
        )}
        <div><dt>Pedido em</dt><dd>{l.criadaEm ? dataHora(l.criadaEm) : '—'}</dd></div>
        <div><dt>Situação</dt><dd>{l.situacao}{l.decididaEm ? ` em ${dataHora(l.decididaEm)}` : ''}</dd></div>
        <div className="largo"><dt>Justificativa</dt><dd>{l.motivo}</dd></div>
        {l.motivoRecusa && <div className="largo"><dt>Motivo da recusa</dt><dd>{l.motivoRecusa}</dd></div>}
      </dl>
      {antigo && <p className="dica">Pedido no formato antigo, sem a nova nota: se aceito, o professor pode alterar as notas por 48 horas.</p>}

      {gestao && l.situacao === 'pendente' && !recusando && (
        <div className="decisao">
          <button className="pequeno positivo" disabled={enviando}
            onClick={() => void decidir({ aceitar: true }, antigo ? 'Pedido aceito: edição liberada por 48 horas.' : 'Pedido aceito: a nota foi alterada.')}>
            <Icone nome="aprovar" />Aceitar
          </button>
          <button className="pequeno perigo" disabled={enviando} onClick={() => setRecusando(true)}><Icone nome="cancelar" />Recusar</button>
        </div>
      )}
      {gestao && l.situacao === 'pendente' && recusando && (
        <div className="decisao">
          <label>Por que está recusando? (o professor vai ver)
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} autoFocus />
          </label>
          <button className="pequeno perigo" disabled={enviando || !motivo.trim()}
            onClick={() => void decidir({ aceitar: false, motivo }, 'Pedido recusado. O professor será avisado.')}>
            <Icone nome="cancelar" />Confirmar recusa
          </button>
          <button className="pequeno" disabled={enviando} onClick={() => setRecusando(false)}>Voltar</button>
        </div>
      )}
    </div>
  );
}

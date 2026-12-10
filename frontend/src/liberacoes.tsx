// Pedidos de liberação para alterar nota em período fechado: dados e avisos de resposta.

export interface Liberacao {
  id: number; solicitante: string; turmaId: number; turma: string; ano: number; disciplinaId: number; disciplina: string;
  bimestre: number; motivo: string; situacao: 'pendente' | 'aprovada' | 'recusada'; motivoRecusa: string | null;
  /** aluno e nota são nulos nos pedidos antigos, que só liberavam a edição por 48 horas. */
  alunoId: number | null; aluno: string | null; nota: number | null; recuperacao: number | null;
  notaAnterior: number | null; recuperacaoAnterior: number | null;
  criadaEm: string | null; decididaEm: string | null;
}

export const valorDaNota = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR'));
export const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Respostas da coordenação que o professor ainda não viu. Cada uma some ao clicar em "Entendi". */
export function Avisos({ avisos, aoDispensar }: { avisos: Liberacao[]; aoDispensar: (id: number) => void }) {
  return (
    <>
      {avisos.map((a) => {
        const recusado = a.situacao === 'recusada';
        const doQue = `${a.aluno ? `${a.aluno} · ` : ''}${a.turma} · ${a.disciplina} · ${a.bimestre}º bimestre`;
        return (
          <div key={a.id} className={`mensagem aviso-pedido ${recusado ? 'erro' : 'sucesso'}`} role={recusado ? 'alert' : 'status'}>
            <div>
              <strong>{recusado ? 'Pedido recusado' : 'Pedido aceito'}:</strong> {doQue}.
              {recusado && <p>Motivo da coordenação: “{a.motivoRecusa}”</p>}
              {!recusado && <p>{a.alunoId === null ? 'Você pode alterar as notas por 48 horas.' : `A nota foi alterada para ${valorDaNota(a.nota)}.`}</p>}
            </div>
            <button type="button" className="pequeno" onClick={() => aoDispensar(a.id)}>Entendi</button>
          </div>
        );
      })}
    </>
  );
}

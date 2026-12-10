import { useEffect, useState } from 'react';
import { api, type Vinculo } from '../api';
import { Frequencia, Nota, Selo, useAcao, type ResumoFrequencia } from '../comum';
import { useFiltro } from '../filtro';
import { FiltroSituacao, OpcoesDeTurma, turmasDe, useOrdenacao } from '../listas';

interface Resultado { notaFinal: number | null; situacaoDaNota: string; bimestres: { valida: number }[] }
interface Linha {
  alunoId: number; nome: string; frequencia: ResumoFrequencia; situacaoNoAno: string;
  porDisciplina: Record<number, Resultado>;
}

const SITUACOES: [string, string][] = [
  ['aprovado', 'Aprovados em todas'], ['reprovado', 'Reprovados (nota ou frequência)'], ['em andamento', 'Em andamento'],
];

/** Soma dos bimestres já lançados. */
const parcialDe = (r: Resultado) => r.bimestres.reduce((soma, b) => soma + Math.round(b.valida * 100), 0) / 100;

/** Visão do ano: a turma inteira em todas as disciplinas a que o usuário tem acesso. */
export function AnoTodo() {
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [turmaId, setTurmaId] = useState<number | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [carregando, setCarregando] = useState(false);
  const { executar, mensagem } = useAcao();
  const [situacao, setSituacao] = useState('');
  const disciplinas = vinculos.filter((v) => v.turmaId === turmaId);

  const filtro = useFiltro(linhas, (l) => l.nome, 'Buscar aluno', {
    restringir: (l) => !situacao || l.situacaoNoAno.startsWith(situacao),
    extra: <FiltroSituacao valor={situacao} opcoes={SITUACOES} aoEscolher={setSituacao} />,
  });
  const { ordenar, cabecalho } = useOrdenacao<Linha>({
    nome: (l) => l.nome,
    // Cada disciplina ordena pela nota exibida: a final ou, antes dela, a parcial.
    ...Object.fromEntries(disciplinas.map((d) => [`d${d.disciplinaId}`, (l: Linha) => {
      const r = l.porDisciplina[d.disciplinaId];
      return r?.bimestres.length ? (r.notaFinal ?? parcialDe(r)) : null;
    }])),
    frequencia: (l) => l.frequencia.percentual,
    situacao: (l) => l.situacaoNoAno,
  }, 'nome');

  useEffect(() => {
    void executar(async () => setVinculos(await api<Vinculo[]>('GET', '/vinculos?atual=1')));
  }, [executar]);


  useEffect(() => {
    let valido = true; // ignora a resposta de uma turma que já deixou de ser a escolhida
    setLinhas([]);
    if (turmaId === null) return;
    setCarregando(true);
    void executar(async () => {
      const quadro = await api<Linha[]>('GET', `/notas/ano?turmaId=${turmaId}`);
      if (valido) setLinhas(quadro);
    }).finally(() => { if (valido) setCarregando(false); });
    return () => { valido = false; };
  }, [turmaId, executar]);

  return (
    <>
      <label className="seletor">
        Turma
        <select value={turmaId ?? ''} onChange={(e) => setTurmaId(Number(e.target.value) || null)}>
          <option value="">Escolha…</option>
          <OpcoesDeTurma turmas={turmasDe(vinculos)} />
        </select>
      </label>
      {mensagem}
      {turmaId === null && <p className="vazio">Escolha a turma para ver o ano todo.</p>}
      {carregando && <p role="status">Carregando…</p>}
      {linhas.length > 0 && (
        <>
          {filtro.campo}
          {filtro.nadaEncontrado}
          <div className="tabela rolavel" tabIndex={0} role="region" aria-label="Notas do ano">
            <table className="notas ano">
              <thead>
                <tr>
                  {cabecalho('nome', 'Aluno')}
                  {disciplinas.map((d) => cabecalho(`d${d.disciplinaId}`, d.disciplina))}
                  {cabecalho('frequencia', 'Frequência no ano')}{cabecalho('situacao', 'Situação')}
                </tr>
              </thead>
              <tbody>
                {ordenar(filtro.filtrados).map((l) => (
                  <tr key={l.alunoId}>
                    <td>{l.nome}</td>
                    {disciplinas.map((d) => {
                      const r = l.porDisciplina[d.disciplinaId];
                      if (!r || r.bimestres.length === 0) return <td key={d.disciplinaId}>—</td>;
                      const parcial = parcialDe(r);
                      return (
                        <td key={d.disciplinaId}>
                          {r.notaFinal !== null
                            ? <><strong><Nota valor={r.notaFinal} minimo={60} /></strong><br /><Selo texto={r.situacaoDaNota} /></>
                            : <><Nota valor={parcial} minimo={r.bimestres.length * 15} /><br /><span className="dica">parcial ({r.bimestres.length}/4)</span></>}
                        </td>
                      );
                    })}
                    <td><Frequencia valor={l.frequencia} /></td>
                    <td><Selo texto={l.situacaoNoAno} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

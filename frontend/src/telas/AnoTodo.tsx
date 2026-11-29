import { useEffect, useState } from 'react';
import { api, type Vinculo } from '../api';
import { Nota, Selo, useAcao } from '../comum';
import { useFiltro } from '../filtro';

interface Resultado { alunoId: number; nome: string; notaFinal: number | null; situacao: string; bimestres: { valida: number }[] }
interface Linha { alunoId: number; nome: string; porDisciplina: Record<number, Resultado> }

/** Visão do ano: a turma inteira em todas as disciplinas a que o usuário tem acesso. */
export function AnoTodo() {
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [turmaId, setTurmaId] = useState<number | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [carregando, setCarregando] = useState(false);
  const { executar, mensagem } = useAcao();
  const filtro = useFiltro(linhas, (l) => l.nome, 'Buscar aluno');

  useEffect(() => {
    void executar(async () => setVinculos(await api<Vinculo[]>('GET', '/vinculos')));
  }, [executar]);

  const turmas = [...new Map(vinculos.map((v) => [v.turmaId, `${v.turma} (${v.ano})`]))];
  const disciplinas = vinculos.filter((v) => v.turmaId === turmaId);

  useEffect(() => {
    let valido = true; // ignora a resposta de uma turma que já deixou de ser a escolhida
    setLinhas([]);
    if (turmaId === null) return;
    setCarregando(true);
    void executar(async () => {
      const escolhidas = vinculos.filter((v) => v.turmaId === turmaId);
      const quadros = await Promise.all(escolhidas.map((v) =>
        api<Resultado[]>('GET', `/notas?turmaId=${turmaId}&disciplinaId=${v.disciplinaId}`)));
      if (!valido) return;
      const porAluno = new Map<number, Linha>();
      quadros.forEach((quadro, i) => quadro.forEach((r) => {
        const linha = porAluno.get(r.alunoId) ?? { alunoId: r.alunoId, nome: r.nome, porDisciplina: {} };
        linha.porDisciplina[escolhidas[i].disciplinaId] = r;
        porAluno.set(r.alunoId, linha);
      }));
      setLinhas([...porAluno.values()]);
    }).finally(() => { if (valido) setCarregando(false); });
    return () => { valido = false; };
  }, [turmaId, vinculos, executar]);

  return (
    <>
      <label className="seletor">
        Turma
        <select value={turmaId ?? ''} onChange={(e) => setTurmaId(Number(e.target.value) || null)}>
          <option value="">Escolha…</option>
          {turmas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
        </select>
      </label>
      {mensagem}
      {turmaId === null && <p className="vazio">Escolha a turma para ver o ano todo.</p>}
      {carregando && <p role="status">Carregando…</p>}
      {linhas.length > 0 && (
        <>
          <p className="dica">
            Cada célula mostra a nota final do ano e a situação. Sem os quatro bimestres, mostra a soma parcial.
            Notas em <span className="abaixo">vermelho</span> estão abaixo da média (60% do que já foi distribuído).
          </p>
          {filtro.campo}
          {filtro.nadaEncontrado}
          <div className="tabela rolavel" tabIndex={0} role="region" aria-label="Notas do ano">
            <table className="notas ano">
              <thead>
                <tr><th>Aluno</th>{disciplinas.map((d) => <th key={d.disciplinaId}>{d.disciplina}</th>)}</tr>
              </thead>
              <tbody>
                {filtro.filtrados.map((l) => (
                  <tr key={l.alunoId}>
                    <td>{l.nome}</td>
                    {disciplinas.map((d) => {
                      const r = l.porDisciplina[d.disciplinaId];
                      if (!r || r.bimestres.length === 0) return <td key={d.disciplinaId}>—</td>;
                      const parcial = r.bimestres.reduce((soma, b) => soma + Math.round(b.valida * 100), 0) / 100;
                      return (
                        <td key={d.disciplinaId}>
                          {r.notaFinal !== null
                            ? <><strong><Nota valor={r.notaFinal} minimo={60} /></strong><br /><Selo texto={r.situacao} /></>
                            : <><Nota valor={parcial} minimo={r.bimestres.length * 15} /><br /><span className="dica">parcial ({r.bimestres.length}/4)</span></>}
                        </td>
                      );
                    })}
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

import { useEffect, useState } from 'react';
import { api, baixar, type Vinculo } from '../api';
import { useAcao } from '../comum';

interface Aluno { alunoId: number; nome: string }

/** H05: boletim em PDF de um aluno ou da turma toda. */
export function Boletim() {
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [turmaId, setTurmaId] = useState<number | null>(null);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [alunoId, setAlunoId] = useState('');
  const [gerando, setGerando] = useState(false);
  const { executar, mensagem } = useAcao();

  useEffect(() => {
    void executar(async () => setVinculos(await api<Vinculo[]>('GET', '/vinculos')));
  }, [executar]);

  const turmas = [...new Map(vinculos.map((v) => [v.turmaId, `${v.turma} (${v.ano})`]))];

  useEffect(() => {
    let valido = true;
    setAlunos([]);
    setAlunoId('');
    const vinculo = vinculos.find((v) => v.turmaId === turmaId);
    if (vinculo) {
      void executar(async () => {
        const lista = await api<Aluno[]>('GET', `/notas?turmaId=${turmaId}&disciplinaId=${vinculo.disciplinaId}`);
        if (valido) setAlunos(lista);
      });
    }
    return () => { valido = false; };
  }, [turmaId, vinculos, executar]);

  async function gerar() {
    setGerando(true);
    const aluno = alunos.find((a) => String(a.alunoId) === alunoId);
    const turma = turmas.find(([id]) => id === turmaId)?.[1] ?? 'turma';
    await executar(() => baixar(
      `/documentos/boletim?turmaId=${turmaId}${aluno ? `&alunoId=${aluno.alunoId}` : ''}`,
      `boletim - ${aluno?.nome ?? turma}.pdf`,
    ), 'Boletim gerado. Confira os downloads do navegador.');
    setGerando(false);
  }

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void gerar(); }}>
        <label>
          Turma
          <select value={turmaId ?? ''} onChange={(e) => setTurmaId(Number(e.target.value) || null)} required>
            <option value="">Escolha…</option>
            {turmas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
        </label>
        <label>
          Aluno
          <select value={alunoId} onChange={(e) => setAlunoId(e.target.value)} disabled={alunos.length === 0}>
            <option value="">Turma toda</option>
            {alunos.map((a) => <option key={a.alunoId} value={a.alunoId}>{a.nome}</option>)}
          </select>
        </label>
        <button type="submit" disabled={!turmaId || gerando}>{gerando ? 'Gerando…' : 'Gerar boletim em PDF'}</button>
      </form>
      {mensagem}
    </>
  );
}

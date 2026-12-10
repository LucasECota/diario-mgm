import { useEffect, useState } from 'react';
import { api, baixar, type Vinculo } from '../api';
import { useAcao } from '../comum';
import { Icone } from '../icones';
import { OpcoesDeTurma, turmasDe } from '../listas';

interface Aluno { alunoId: number; nome: string }

/** Documentos oficiais em PDF: boletim (H05) e histórico escolar (H07). */
export function Boletim() {
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [turmaId, setTurmaId] = useState<number | null>(null);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [alunoId, setAlunoId] = useState('');
  const [gerando, setGerando] = useState(false);
  const { executar, mensagem } = useAcao();

  useEffect(() => {
    void executar(async () => setVinculos(await api<Vinculo[]>('GET', '/vinculos?atual=1')));
  }, [executar]);

  const turmas = turmasDe(vinculos);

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
    const escolhida = turmas.find((t) => t.id === turmaId);
    const turma = escolhida ? `${escolhida.nome} (${escolhida.ano})` : 'turma';
    await executar(() => baixar(
      `/documentos/boletim?turmaId=${turmaId}${aluno ? `&alunoId=${aluno.alunoId}` : ''}`,
      `boletim - ${aluno?.nome ?? turma}.pdf`,
    ), 'Boletim gerado. Confira os downloads do navegador.');
    setGerando(false);
  }

  async function gerarHistorico() {
    setGerando(true);
    const aluno = alunos.find((a) => String(a.alunoId) === alunoId);
    await executar(() => baixar(`/documentos/historico?alunoId=${alunoId}`, `histórico - ${aluno?.nome}.pdf`),
      'Histórico gerado. Confira os downloads do navegador.');
    setGerando(false);
  }

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void gerar(); }}>
        <label>
          Turma
          <select value={turmaId ?? ''} onChange={(e) => setTurmaId(Number(e.target.value) || null)} required>
            <option value="">Escolha…</option>
            <OpcoesDeTurma turmas={turmas} />
          </select>
        </label>
        <label>
          Aluno
          <select value={alunoId} onChange={(e) => setAlunoId(e.target.value)} disabled={alunos.length === 0}>
            <option value="">Turma toda</option>
            {alunos.map((a) => <option key={a.alunoId} value={a.alunoId}>{a.nome}</option>)}
          </select>
        </label>
        <div className="botoes">
          <button type="submit" disabled={!turmaId || gerando}><Icone nome="baixar" />{gerando ? 'Gerando…' : 'Gerar boletim'}</button>
          <button type="button" disabled={!alunoId || gerando} onClick={() => void gerarHistorico()}><Icone nome="documento" />Gerar histórico escolar</button>
        </div>
      </form>
      <p className="dica">O boletim sai para um aluno ou para a turma toda. O histórico reúne todos os anos de um aluno: escolha o nome para habilitá-lo.</p>
      {mensagem}
    </>
  );
}

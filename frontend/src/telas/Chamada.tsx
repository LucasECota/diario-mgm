import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Usuario } from '../api';
import { useAcao, useVinculos, valores } from '../comum';

interface Aula { id: number; data: string; numero: number }
interface Linha { alunoId: number; nome: string; presente: boolean }
interface Quadro { alunoId: number; nome: string }

const hoje = () => new Intl.DateTimeFormat('en-CA').format(new Date());

export function Chamada({ usuario }: { usuario: Usuario }) {
  const { atual, seletor } = useVinculos();
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [corrigindo, setCorrigindo] = useState<Aula | null>(null);
  const { executar, mensagem } = useAcao();
  const gestao = usuario.papel === 'gestao';

  // O quadro de notas já traz os alunos da turma, com a mesma permissão da chamada.
  const alunosDaTurma = useCallback(
    () => api<Quadro[]>('GET', `/notas?turmaId=${atual!.turmaId}&disciplinaId=${atual!.disciplinaId}`),
    [atual]);

  const carregar = useCallback(() => executar(async () => {
    setCorrigindo(null);
    if (!atual) {
      setLinhas([]);
      setAulas([]);
      return;
    }
    const alunos = await alunosDaTurma();
    // Todos começam como presentes: o professor só marca as faltas.
    setLinhas(alunos.map((a) => ({ alunoId: a.alunoId, nome: a.nome, presente: true })));
    setAulas(await api('GET', `/chamadas?turmaId=${atual.turmaId}&disciplinaId=${atual.disciplinaId}`));
  }), [atual?.id, executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function abrir(aula: Aula) {
    await executar(async () => {
      const [{ presencas }, alunos] = await Promise.all([
        api<{ presencas: { alunoId: number; presente: boolean }[] }>('GET', `/chamadas/${aula.id}`),
        alunosDaTurma(),
      ]);
      setLinhas(presencas.map((p) => ({
        ...p, nome: alunos.find((a) => a.alunoId === p.alunoId)?.nome ?? `Aluno ${p.alunoId}`,
      })));
      setCorrigindo(aula);
    });
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    const dados = valores(evento);
    const presencas = linhas.map(({ alunoId, presente }) => ({ alunoId, presente }));
    const ok = await executar(() => corrigindo
      ? api('PUT', `/chamadas/${corrigindo.id}`, { presencas, justificativa: dados.justificativa })
      : api('POST', '/chamadas', {
        turmaId: atual!.turmaId, disciplinaId: atual!.disciplinaId, data: dados.data,
        aula: Number(dados.aula), presencas,
      }), 'Chamada salva.');
    if (ok) {
      setAulas(await api('GET', `/chamadas?turmaId=${atual!.turmaId}&disciplinaId=${atual!.disciplinaId}`));
      setCorrigindo(null);
    }
  }

  return (
    <>
      {seletor}
      {mensagem}
      {atual && (!gestao || corrigindo) && (
        <form className="coluna" onSubmit={salvar}>
          {corrigindo ? (
            <>
              <h3>Corrigir chamada de {corrigindo.data}, aula {corrigindo.numero}</h3>
              <label>Justificativa<input name="justificativa" required /></label>
            </>
          ) : (
            <>
              <label>Data<input name="data" type="date" defaultValue={hoje()} required /></label>
              <label>Aula do dia<input name="aula" type="number" min={1} max={10} defaultValue={1} required /></label>
            </>
          )}
          <fieldset>
            <legend>Marque quem está presente</legend>
            {linhas.map((l) => (
              <label key={l.alunoId} className="marca">
                <input type="checkbox" checked={l.presente} onChange={(e) => setLinhas(
                  linhas.map((x) => (x.alunoId === l.alunoId ? { ...x, presente: e.target.checked } : x)))} />
                {l.nome}
              </label>
            ))}
          </fieldset>
          <button type="submit">Salvar chamada</button>
          {corrigindo && <button type="button" onClick={() => void carregar()}>Cancelar</button>}
        </form>
      )}
      {atual && (
        <>
          <h3>Chamadas salvas</h3>
          <ul>
            {aulas.map((a) => (
              <li key={a.id}>
                {a.data} · aula {a.numero} {gestao && <button onClick={() => void abrir(a)}>Corrigir</button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

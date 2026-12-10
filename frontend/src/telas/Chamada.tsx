import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, type Usuario } from '../api';
import { Selo, useAcao, useVinculos, valores } from '../comum';
import { useFiltro } from '../filtro';
import { Icone } from '../icones';

interface Aula { id: number; data: string; numero: number }
interface Linha { alunoId: number; nome: string; presente: boolean }
interface Quadro { alunoId: number; nome: string }

const hoje = () => new Intl.DateTimeFormat('en-CA').format(new Date());

function Detalhe({ linhas }: { linhas: Linha[] }) {
  const grupos = [
    { titulo: 'Faltaram', nomes: linhas.filter((l) => !l.presente) },
    { titulo: 'Presentes', nomes: linhas.filter((l) => l.presente) },
  ];
  return (
    <div className="detalhe">
      {grupos.map((g) => (
        <section key={g.titulo}>
          <h4>{g.titulo} ({g.nomes.length})</h4>
          {g.nomes.length === 0
            ? <p className="dica">Ninguém.</p>
            : <ul>{g.nomes.map((l) => <li key={l.alunoId}>{l.nome}</li>)}</ul>}
        </section>
      ))}
    </div>
  );
}

export function Chamada({ usuario }: { usuario: Usuario }) {
  const { atual, seletor } = useVinculos();
  const [aulas, setAulas] = useState<Aula[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [corrigindo, setCorrigindo] = useState<Aula | null>(null);
  const [fechada, setFechada] = useState(false); // a lista de presença some depois de salvar
  const { executar, mensagem } = useAcao();
  const [vista, setVista] = useState<{ aulaId: number; linhas: Linha[] } | null>(null);
  const gestao = usuario.papel === 'gestao';
  const alunos = useFiltro(linhas, (l) => l.nome, 'Buscar aluno');

  // O quadro de notas já traz os alunos da turma, com a mesma permissão da chamada.
  const alunosDaTurma = useCallback(
    () => api<Quadro[]>('GET', `/notas?turmaId=${atual!.turmaId}&disciplinaId=${atual!.disciplinaId}`),
    [atual]);

  // Só a carga mais recente vale: uma resposta atrasada de outra turma é descartada.
  const carga = useRef(0);
  const carregar = useCallback(() => executar(async () => {
    const minha = ++carga.current;
    setCorrigindo(null);
    setFechada(false);
    setVista(null);
    setLinhas([]);
    setAulas([]);
    if (!atual) return;
    const [alunos, salvas] = await Promise.all([
      alunosDaTurma(),
      api<Aula[]>('GET', `/chamadas?turmaId=${atual.turmaId}&disciplinaId=${atual.disciplinaId}`),
    ]);
    if (minha !== carga.current) return;
    // Todos começam como presentes: o professor só marca as faltas.
    setLinhas(alunos.map((a) => ({ alunoId: a.alunoId, nome: a.nome, presente: true })));
    setAulas(salvas);
  }), [atual?.id, executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  /** Presenças de uma chamada salva, com os nomes dos alunos em ordem alfabética. */
  async function lerChamada(aulaId: number): Promise<Linha[]> {
    const [{ presencas }, turma] = await Promise.all([
      api<{ presencas: { alunoId: number; presente: boolean }[] }>('GET', `/chamadas/${aulaId}`),
      alunosDaTurma(),
    ]);
    return presencas
      .map((p) => ({ ...p, nome: turma.find((a) => a.alunoId === p.alunoId)?.nome ?? `Aluno ${p.alunoId}` }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  async function ver(aula: Aula) {
    if (vista?.aulaId === aula.id) {
      setVista(null);
      return;
    }
    await executar(async () => setVista({ aulaId: aula.id, linhas: await lerChamada(aula.id) }));
  }

  async function abrir(aula: Aula) {
    await executar(async () => {
      setLinhas(await lerChamada(aula.id));
      setCorrigindo(aula);
      setVista(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
      setFechada(true);
      alunos.limpar();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function novaChamada() {
    setLinhas(linhas.map((l) => ({ ...l, presente: true })));
    setFechada(false);
  }

  return (
    <>
      {seletor}
      {mensagem}
      {!atual && <p className="vazio">Escolha a turma e a disciplina para começar.</p>}
      {atual && !gestao && fechada && (
        <button type="button" className="editar" onClick={novaChamada}><Icone nome="adicionar" />Nova chamada</button>
      )}
      {atual && (corrigindo || (!gestao && !fechada)) && (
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
            <div className="resumo">
              <span aria-live="polite">{linhas.filter((l) => l.presente).length} de {linhas.length} presentes</span>
              <button type="button" className="pequeno positivo" onClick={() => setLinhas(linhas.map((l) => ({ ...l, presente: true })))}><Icone nome="todos" />Todos presentes</button>
              <button type="button" className="pequeno perigo" onClick={() => setLinhas(linhas.map((l) => ({ ...l, presente: false })))}><Icone nome="remover" />Todos ausentes</button>
            </div>
            {alunos.campo}
            {alunos.nadaEncontrado}
            <div className="presencas rolavel">
            {alunos.filtrados.map((l) => (
              <label key={l.alunoId} className="marca">
                <input type="checkbox" checked={l.presente} onChange={(e) => setLinhas(
                  linhas.map((x) => (x.alunoId === l.alunoId ? { ...x, presente: e.target.checked } : x)))} />
                {l.nome}
                <Selo texto={l.presente ? 'presente' : 'falta'} />
              </label>
            ))}
            </div>
          </fieldset>
          <button type="submit"><Icone nome="salvar" />Salvar chamada</button>
          {corrigindo && <button type="button" onClick={() => void carregar()}><Icone nome="cancelar" />Cancelar</button>}
        </form>
      )}
      {atual && (
        <>
          <h3>Chamadas salvas</h3>
          {aulas.length === 0 && <p className="vazio">Nenhuma chamada salva para essa turma e disciplina.</p>}
          {aulas.length > 0 && <p className="dica">Clique em uma chamada para ver quem faltou e quem estava presente.</p>}
          <ul className="lista rolavel chamadas" tabIndex={0} aria-label="Chamadas salvas">
            {aulas.map((a) => (
              <li key={a.id}>
                <button
                  type="button" className="abrir" aria-expanded={vista?.aulaId === a.id}
                  onClick={() => void ver(a)}
                >
                  <span aria-hidden="true">{vista?.aulaId === a.id ? '▾' : '▸'}</span>
                  {a.data.split('-').reverse().join('/')} · aula {a.numero}
                </button>
                {gestao && <button className="pequeno editar" onClick={() => void abrir(a)}><Icone nome="editar" />Corrigir</button>}
                {vista?.aulaId === a.id && <Detalhe linhas={vista.linhas} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

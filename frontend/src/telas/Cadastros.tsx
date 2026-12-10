import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, type Registro, type Usuario, type Vinculo } from '../api';
import { Selo, useAcao, valores } from '../comum';
import { useFiltro } from '../filtro';
import { Categorias, FiltroSituacao, OpcoesDeTurma, useOrdenacao, type Valor } from '../listas';

interface Campo { nome: string; rotulo: string; tipo?: 'text' | 'number' | 'date' | 'password'; opcoes?: [string, string][]; opcional?: boolean }

const ENTIDADES: Record<string, string> = {
  alunos: 'Alunos', professores: 'Professores', turmas: 'Turmas', disciplinas: 'Disciplinas', salas: 'Salas',
};

function campos(entidade: string, contas: Usuario[], turmas: Registro[], disciplinas: Registro[], editando: boolean): Campo[] {
  const nome: Campo = { nome: 'nome', rotulo: 'Nome' };
  switch (entidade) {
    case 'alunos': {
      const dados: Campo[] = [nome, { nome: 'dataNascimento', rotulo: 'Nascimento', tipo: 'date', opcional: true },
        { nome: 'responsavel', rotulo: 'Responsável', opcional: true }];
      if (editando) return dados;
      // Aluno novo já é matriculado em uma turma do ano letivo mais recente.
      const ano = Math.max(0, ...turmas.map((t) => t.ano as number));
      const opcoes = turmas.filter((t) => t.ativo && t.ano === ano)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
        .map((t): [string, string] => [String(t.id), `${t.nome} (${ano})`]);
      return [...dados, { nome: 'turmaId', rotulo: 'Turma', opcoes }];
    }
    case 'professores': {
      const disciplina: Campo = {
        nome: 'disciplinaId', rotulo: 'Disciplina', opcional: editando,
        opcoes: disciplinas.filter((d) => d.ativo).map((d): [string, string] => [String(d.id), d.nome]),
      };
      // No cadastro, a conta de acesso é criada junto; na edição, dá para trocar o vínculo.
      if (!editando) {
        return [nome, disciplina, { nome: 'login', rotulo: 'Login de acesso' },
          { nome: 'senha', rotulo: 'Senha (mínimo 6 caracteres)', tipo: 'password' }];
      }
      return [nome, disciplina, {
        nome: 'usuarioId', rotulo: 'Conta de acesso', opcional: true,
        opcoes: contas.filter((c) => c.papel === 'professor').map((c) => [String(c.id), c.login]),
      }];
    }
    case 'turmas':
      return [nome, { nome: 'ano', rotulo: 'Ano letivo', tipo: 'number' },
        { nome: 'turno', rotulo: 'Turno', opcoes: [['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']] }];
    case 'salas':
      return [nome, { nome: 'capacidade', rotulo: 'Capacidade', tipo: 'number' }];
    default:
      return [nome];
  }
}

const TURNOS: Record<string, string> = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
const ATIVOS: [string, string][] = [['ativo', 'Ativos'], ['inativo', 'Inativos']];
const situacaoDe = (r: { ativo: boolean }) => (r.ativo ? 'ativo' : 'inativo');
const disciplinasDe = (r: Registro) => (r.disciplinas as string[] | undefined) ?? [];
const porNome = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

/** Ano letivo mais recente em que há aluno matriculado: é dele que saem as categorias de turma. */
const anoDasTurmas = (alunos: Registro[]) => Math.max(0, ...alunos.map((a) => Number(a.turmaAno ?? 0)));

interface Coluna { chave: string; rotulo: string; valor: (r: Registro) => Valor; celula?: (r: Registro) => ReactNode }

function colunas(entidade: string, anoAtual: number): Coluna[] {
  const nome: Coluna = { chave: 'nome', rotulo: 'Nome', valor: (r) => r.nome };
  const situacao: Coluna = {
    chave: 'situacao', rotulo: 'Situação', valor: situacaoDe, celula: (r) => <Selo texto={situacaoDe(r)} />,
  };
  const especificas: Record<string, Coluna[]> = {
    alunos: [{
      // Turma de um ano anterior aparece com o ano, para não passar por atual.
      chave: 'turma', rotulo: 'Turma',
      valor: (r) => (!r.turma ? null : r.turmaAno === anoAtual ? String(r.turma) : `${String(r.turma)} (${String(r.turmaAno)})`),
    }],
    professores: [{ chave: 'disciplinas', rotulo: 'Disciplinas', valor: (r) => disciplinasDe(r).join(', ') }],
    turmas: [
      { chave: 'ano', rotulo: 'Ano letivo', valor: (r) => r.ano as number },
      { chave: 'turno', rotulo: 'Turno', valor: (r) => TURNOS[String(r.turno)] },
    ],
    salas: [{ chave: 'capacidade', rotulo: 'Capacidade', valor: (r) => r.capacidade as number }],
  };
  return [nome, ...(especificas[entidade] ?? []), situacao];
}

interface Grupo { valor: string; rotulo: string; contem: (r: Registro) => boolean }

/** Categorias de cada cadastro; a primeira é a que abre. Professores, disciplinas e salas são poucos e não têm. */
function grupos(entidade: string, registros: Registro[]): { titulo: string; lista: Grupo[] } {
  const todos: Grupo = { valor: 'todos', rotulo: 'Todos', contem: () => true };
  switch (entidade) {
    case 'alunos': {
      const ano = anoDasTurmas(registros);
      const turmas = [...new Map(registros.filter((r) => r.turmaAno === ano).map((r) => [r.turmaId as number, String(r.turma)]))]
        .sort((a, b) => porNome(a[1], b[1]));
      return {
        titulo: ano ? `Turmas de ${ano}` : 'Turmas',
        lista: [
          ...turmas.map(([id, nome]) => ({ valor: String(id), rotulo: nome, contem: (r: Registro) => r.turmaId === id })),
          { valor: 'sem', rotulo: 'Sem turma', contem: (r) => !ano || r.turmaAno !== ano },
          todos,
        ],
      };
    }
    case 'turmas': {
      const anos = [...new Set(registros.map((r) => r.ano as number))].sort((a, b) => b - a);
      return {
        titulo: 'Ano letivo',
        lista: [...anos.map((a) => ({ valor: String(a), rotulo: String(a), contem: (r: Registro) => r.ano === a })), todos],
      };
    }
    default:
      return { titulo: '', lista: [] };
  }
}

/**
 * Escolha do aluno em dois passos: primeiro o grupo, depois o nome. Abre em quem está sem turma,
 * que é quem normalmente falta matricular.
 */
function EscolhaDeAluno({ alunos }: { alunos: Registro[] }) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const ano = anoDasTurmas(alunos);
  const { lista } = grupos('alunos', alunos);
  const semTurma = lista.find((g) => g.valor === 'sem')!;
  const opcoes = [
    semTurma,
    ...lista.filter((g) => g.valor !== 'sem' && g.valor !== 'todos'),
    { ...lista.find((g) => g.valor === 'todos')!, rotulo: 'Todos os alunos' },
  ];
  const grupo = opcoes.find((g) => g.valor === escolhido)
    ?? (alunos.some(semTurma.contem) ? opcoes[0] : opcoes[opcoes.length - 1]);

  // Dentro do grupo, os nomes continuam separados pela turma atual ou pela última em que estiveram.
  const secaoDe = (a: Registro) => {
    if (!a.turma) return 'Nunca matriculados';
    return a.turmaAno === ano ? `${String(a.turma)} (${ano})` : `Última turma: ${String(a.turma)} (${String(a.turmaAno)})`;
  };
  const visiveis = alunos.filter(grupo.contem);
  // "Nunca matriculados" primeiro; depois as turmas em ordem.
  const secoes = [...new Set(visiveis.map(secaoDe))]
    .sort((a, b) => Number(b.startsWith('Nunca')) - Number(a.startsWith('Nunca')) || porNome(a, b));

  return (
    <>
      {/* Sem "name": só filtra a lista, não é enviado no formulário */}
      <label>
        Alunos de
        <select value={grupo.valor} onChange={(e) => setEscolhido(e.target.value)}>
          {opcoes.map((g) => <option key={g.valor} value={g.valor}>{g.rotulo} ({alunos.filter(g.contem).length})</option>)}
        </select>
      </label>
      <label>
        Aluno
        <select key={grupo.valor} name="alunoId" required>
          <option value="">{visiveis.length ? 'Escolha…' : 'Nenhum aluno neste grupo'}</option>
          {secoes.map((secao) => (
            <optgroup key={secao} label={secao}>
              {visiveis.filter((a) => secaoDe(a) === secao).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
    </>
  );
}

/** Converte o formulário no JSON da API (números como número; vazios omitidos). */
function corpoDe(dados: Record<string, string>) {
  return Object.fromEntries(Object.entries(dados)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => [k, ['ano', 'capacidade', 'usuarioId', 'turmaId', 'disciplinaId'].includes(k) ? Number(v) : v]));
}

export function Cadastros() {
  const [entidade, setEntidade] = useState('alunos');
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [editando, setEditando] = useState<Registro | null>(null);
  const [contas, setContas] = useState<Usuario[]>([]);
  const [turmas, setTurmas] = useState<Registro[]>([]);
  const [disciplinas, setDisciplinas] = useState<Registro[]>([]);
  const { executar, mensagem } = useAcao();
  const [categoria, setCategoria] = useState<string | null>(null);
  const [situacao, setSituacao] = useState('');
  const { titulo, lista } = grupos(entidade, registros);
  const grupo = lista.find((g) => g.valor === categoria) ?? lista[0];
  const daSituacao = (r: Registro) => !situacao || situacaoDe(r) === situacao;
  // A busca por nome vale para todas as categorias: quem procura nem sempre sabe a turma.
  const { filtrados, buscando, campo, nadaEncontrado, limpar } = useFiltro(registros, (r) => r.nome, 'Buscar por nome', {
    restringir: (r, comBusca) => daSituacao(r) && (comBusca || !grupo || grupo.contem(r)),
    extra: <FiltroSituacao valor={situacao} opcoes={ATIVOS} aoEscolher={setSituacao} />,
  });
  const tabela = colunas(entidade, anoDasTurmas(registros));
  const { ordenar, cabecalho } = useOrdenacao(Object.fromEntries(tabela.map((c) => [c.chave, c.valor])), 'nome');

  const carregar = useCallback(() => executar(async () => {
    setRegistros(await api<Registro[]>('GET', `/${entidade}`));
    setContas(await api<Usuario[]>('GET', '/acesso/usuarios'));
    if (entidade === 'alunos') setTurmas(await api<Registro[]>('GET', '/turmas'));
    if (entidade === 'professores') setDisciplinas(await api<Registro[]>('GET', '/disciplinas'));
  }), [entidade, executar]);

  useEffect(() => {
    setRegistros([]);
    setEditando(null);
    setCategoria(null);
    setSituacao('');
    limpar();
    void carregar();
  }, [carregar]);

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    const formulario = evento.currentTarget;
    const corpo = corpoDe(valores(evento));
    const ok = await executar(() => editando
      ? api('PUT', `/${entidade}/${editando.id}`, corpo)
      : api('POST', `/${entidade}`, corpo), editando ? 'Alterações salvas.' : 'Cadastro realizado.');
    if (ok) {
      formulario.reset();
      setEditando(null);
      await carregar();
    }
  }

  return (
    <>
      <nav className="sub">
        {Object.entries(ENTIDADES).map(([chave, rotulo]) => (
          <button key={chave} aria-pressed={chave === entidade} onClick={() => setEntidade(chave)}>{rotulo}</button>
        ))}
      </nav>

      <form key={`${entidade}-${editando?.id ?? 'novo'}`} onSubmit={salvar}>
        {campos(entidade, contas, turmas, disciplinas, editando !== null).map((c) => {
          const inicial = String(editando?.[c.nome] ?? '');
          return (
            <label key={c.nome}>
              {c.rotulo}
              {c.opcoes ? (
                <select name={c.nome} defaultValue={inicial} required={!c.opcional}>
                  <option value="">—</option>
                  {c.opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
                </select>
              ) : (
                <input
                  name={c.nome} type={c.tipo ?? 'text'} defaultValue={inicial} required={!c.opcional}
                  minLength={c.tipo === 'password' ? 6 : undefined}
                  autoComplete={c.tipo === 'password' ? 'new-password' : 'off'}
                />
              )}
            </label>
          );
        })}
        <button type="submit">{editando ? 'Salvar alterações' : 'Cadastrar'}</button>
        {editando && <button type="button" onClick={() => setEditando(null)}>Cancelar</button>}
      </form>
      {mensagem}

      {registros.length > 0 && lista.length > 0 && (
        <>
          <Categorias
            rotulo={titulo} atual={buscando ? null : grupo.valor}
            opcoes={lista.map((g) => ({ ...g, total: registros.filter((r) => daSituacao(r) && g.contem(r)).length }))}
            aoEscolher={(valor) => { setCategoria(valor); limpar(); }}
          />
          {buscando && <p className="dica" role="status">A busca procura em todos os registros, de qualquer categoria.</p>}
        </>
      )}
      {campo}
      {filtrados.length > 0 && <div className="tabela rolavel" tabIndex={0} role="region" aria-label={`Lista de ${ENTIDADES[entidade].toLowerCase()}`}><table>
        <thead><tr>{tabela.map((c) => cabecalho(c.chave, c.rotulo))}<th className="acoes">Ações</th></tr></thead>
        <tbody>
          {ordenar(filtrados).map((r) => (
            <tr key={r.id} className={r.ativo ? '' : 'inativo'}>
              {tabela.map((c) => <td key={c.chave}>{c.celula ? c.celula(r) : (c.valor(r) || '—')}</td>)}
              <td className="acoes">
                <button className="pequeno" aria-label={`Editar ${r.nome}`} onClick={() => {
                  setEditando(r);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}>Editar</button>
                <button className={`pequeno ${r.ativo ? 'perigo' : ''}`} onClick={async () => {
                  const pergunta = entidade === 'professores'
                    ? `Desativar o professor "${r.nome}"? Ele não conseguirá mais entrar no sistema. Dá para reativar depois.`
                    : `Inativar "${r.nome}"? Nada é apagado e dá para reativar depois.`;
                  if (r.ativo && !window.confirm(pergunta)) return;
                  if (await executar(() => api('PATCH', `/${entidade}/${r.id}`, { ativo: !r.ativo }))) await carregar();
                }}>{r.ativo ? (entidade === 'professores' ? 'Desativar' : 'Inativar') : 'Reativar'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>}
      {nadaEncontrado}
      {registros.length === 0 && <p className="vazio">Nenhum registro ainda. Use o formulário acima para cadastrar.</p>}
    </>
  );
}

export function Organizacao() {
  const [listas, setListas] = useState<Record<string, Registro[]>>({});
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const { executar, mensagem } = useAcao();
  // Os vínculos se acumulam a cada ano letivo: abre no ano mais recente, uma turma por vez.
  const [anoEscolhido, setAno] = useState<string | null>(null);
  const [turmaEscolhida, setTurma] = useState<string | null>(null);
  const anos = [...new Set(vinculos.map((v) => v.ano))].sort((a, b) => b - a).map(String);
  const ano = anoEscolhido ?? anos[0] ?? 'todos';
  const doAno = vinculos.filter((v) => String(v.ano) === ano);
  const turmas = [...new Map(doAno.map((v) => [String(v.turmaId), v.turma]))].sort((a, b) => porNome(a[1], b[1]));
  const turma = turmaEscolhida === 'todas' || turmas.some(([id]) => id === turmaEscolhida) ? turmaEscolhida : (turmas[0]?.[0] ?? 'todas');
  const filtro = useFiltro(vinculos, (v) => `${v.turma} ${v.disciplina} ${v.professor}`, 'Buscar por turma, disciplina ou professor', {
    restringir: (v, buscando) => buscando || ano === 'todos'
      || (String(v.ano) === ano && (turma === 'todas' || String(v.turmaId) === turma)),
  });
  const { ordenar, cabecalho } = useOrdenacao<Vinculo>({
    turma: (v) => v.turma, ano: (v) => v.ano, disciplina: (v) => v.disciplina, professor: (v) => v.professor,
  }, 'turma');

  const carregar = useCallback(() => executar(async () => {
    const nomes = ['alunos', 'professores', 'turmas', 'disciplinas'];
    const respostas = await Promise.all(nomes.map((n) => api<Registro[]>('GET', `/${n}`)));
    setListas(Object.fromEntries(nomes.map((n, i) => [n, respostas[i].filter((r) => r.ativo)])));
    setVinculos(await api<Vinculo[]>('GET', '/vinculos'));
  }), [executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const escolha = (nome: string, rotulo: string, lista: string) => (
    <label>
      {rotulo}
      <select name={nome} required>
        <option value="">Escolha…</option>
        {lista === 'turmas'
          ? <OpcoesDeTurma turmas={(listas.turmas ?? []).map((t) => ({ id: t.id, nome: t.nome, ano: t.ano as number }))} />
          : (listas[lista] ?? []).map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
      </select>
    </label>
  );

  const enviar = (caminho: string, sucesso: string) => async (evento: FormEvent<HTMLFormElement>) => {
    const corpo = Object.fromEntries(Object.entries(valores(evento)).map(([k, v]) => [k, Number(v)]));
    if (await executar(() => api('POST', caminho, corpo), sucesso)) {
      // Recarrega sem usar executar, que apagaria a mensagem de sucesso.
      const alunos = (await api<Registro[]>('GET', '/alunos')).filter((a) => a.ativo);
      setListas((antes) => ({ ...antes, alunos }));
      setVinculos(await api<Vinculo[]>('GET', '/vinculos'));
    }
  };

  return (
    <>
      {mensagem}
      <h3>Matricular aluno</h3>
      <form onSubmit={enviar('/matriculas', 'Matrícula registrada.')}>
        <EscolhaDeAluno alunos={listas.alunos ?? []} />
        {escolha('turmaId', 'Turma', 'turmas')}
        <button type="submit">Matricular</button>
      </form>

      <h3>Professor de cada turma e disciplina</h3>
      <form onSubmit={enviar('/vinculos', 'Vínculo criado.')}>
        {escolha('turmaId', 'Turma', 'turmas')}
        {escolha('disciplinaId', 'Disciplina', 'disciplinas')}
        {escolha('professorId', 'Professor', 'professores')}
        <button type="submit">Vincular</button>
      </form>
      {vinculos.length > 0 && (
        <>
          <Categorias
            rotulo="Ano letivo" atual={filtro.buscando ? null : ano}
            opcoes={[
              ...anos.map((a) => ({ valor: a, rotulo: a, total: vinculos.filter((v) => String(v.ano) === a).length })),
              { valor: 'todos', rotulo: 'Todos', total: vinculos.length },
            ]}
            aoEscolher={(valor) => { setAno(valor); setTurma(null); filtro.limpar(); }}
          />
          {ano !== 'todos' && (
            <Categorias
              rotulo="Turma" atual={filtro.buscando ? null : turma}
              opcoes={[
                ...turmas.map(([id, nome]) => ({ valor: id, rotulo: nome, total: doAno.filter((v) => String(v.turmaId) === id).length })),
                { valor: 'todas', rotulo: 'Todas', total: doAno.length },
              ]}
              aoEscolher={(valor) => { setTurma(valor); filtro.limpar(); }}
            />
          )}
          {filtro.buscando && <p className="dica" role="status">A busca procura em todos os anos e turmas.</p>}
        </>
      )}
      {filtro.campo}
      {filtro.nadaEncontrado}
      {filtro.filtrados.length > 0 && <div className="tabela rolavel" tabIndex={0} role="region" aria-label="Vínculos"><table>
        <thead>
          <tr>
            {cabecalho('turma', 'Turma')}{cabecalho('ano', 'Ano')}{cabecalho('disciplina', 'Disciplina')}{cabecalho('professor', 'Professor')}
            <th className="acoes">Ações</th>
          </tr>
        </thead>
        <tbody>
          {ordenar(filtro.filtrados).map((v) => (
            <tr key={v.id}>
              <td>{v.turma}</td>
              <td>{v.ano}</td>
              <td>{v.disciplina}</td>
              <td>{v.professor}</td>
              <td className="acoes">
                <button className="pequeno perigo" aria-label={`Remover ${v.professor} de ${v.disciplina}, ${v.turma} (${v.ano})`} onClick={async () => {
                  if (!window.confirm(`Remover o vínculo de ${v.professor} com ${v.disciplina} na turma ${v.turma}?`)) return;
                  if (await executar(() => api('PATCH', `/vinculos/${v.id}/inativar`))) await carregar();
                }}>Remover</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>}
    </>
  );
}

type Conta = Usuario & { ativo: boolean };
const PERFIS = { gestao: 'Coordenação', professor: 'Professor' };

export function Contas() {
  const [contas, setContas] = useState<Conta[]>([]);
  const { executar, mensagem } = useAcao();
  const [perfil, setPerfil] = useState('todos');
  const [situacao, setSituacao] = useState('');
  const daSituacao = (c: Conta) => !situacao || situacaoDe(c) === situacao;
  const filtro = useFiltro(contas, (c) => `${c.nome} ${c.login}`, 'Buscar por nome ou login', {
    restringir: (c, buscando) => daSituacao(c) && (buscando || perfil === 'todos' || c.papel === perfil),
    extra: <FiltroSituacao valor={situacao} opcoes={[['ativo', 'Ativas'], ['inativo', 'Inativas']]} aoEscolher={setSituacao} />,
  });
  const { ordenar, cabecalho } = useOrdenacao<Conta>({
    nome: (c) => c.nome, login: (c) => c.login, perfil: (c) => PERFIS[c.papel], situacao: situacaoDe,
  }, 'nome');
  const carregar = useCallback(
    () => executar(async () => setContas(await api('GET', '/acesso/usuarios'))), [executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <>
      <p className="aviso">
        Para cadastrar um <strong>professor</strong>, use <strong>Cadastros → Professores</strong>: o login dele é criado junto.
        Aqui você cria apenas contas de coordenação.
      </p>
      <h3>Novo coordenador</h3>
      <form onSubmit={async (evento) => {
        const formulario = evento.currentTarget;
        const corpo = { ...valores(evento), papel: 'gestao' };
        if (await executar(() => api('POST', '/acesso/usuarios', corpo), 'Conta criada.')) {
          formulario.reset();
          await carregar();
        }
      }}>
        <label>Nome<input name="nome" required /></label>
        <label>Login<input name="login" required autoComplete="off" /></label>
        <label>Senha<input name="senha" type="password" required minLength={6} autoComplete="new-password" /><span className="dica">Mínimo de 6 caracteres</span></label>
        <button type="submit">Criar coordenador</button>
      </form>
      {mensagem}
      <h3>Todas as contas</h3>
      {contas.length > 0 && (
        <>
          <Categorias
            rotulo="Perfil" atual={filtro.buscando ? null : perfil}
            opcoes={[['todos', 'Todas'], ['gestao', 'Coordenação'], ['professor', 'Professores']].map(([valor, rotulo]) => ({
              valor, rotulo, total: contas.filter((c) => daSituacao(c) && (valor === 'todos' || c.papel === valor)).length,
            }))}
            aoEscolher={(valor) => { setPerfil(valor); filtro.limpar(); }}
          />
          {filtro.buscando && <p className="dica" role="status">A busca procura em todos os perfis.</p>}
        </>
      )}
      {filtro.campo}
      {filtro.nadaEncontrado}
      {filtro.filtrados.length > 0 && <div className="tabela rolavel" tabIndex={0} role="region" aria-label="Contas"><table>
        <thead>
          <tr>
            {cabecalho('nome', 'Nome')}{cabecalho('login', 'Login')}{cabecalho('perfil', 'Perfil')}{cabecalho('situacao', 'Situação')}
            <th className="acoes">Ações</th>
          </tr>
        </thead>
        <tbody>
          {ordenar(filtro.filtrados).map((c) => (
            <tr key={c.id} className={c.ativo ? '' : 'inativo'}>
              <td>{c.nome}</td>
              <td>{c.login}</td>
              <td>{PERFIS[c.papel]}</td>
              <td><Selo texto={situacaoDe(c)} /></td>
              <td className="acoes">
                <button className={`pequeno ${c.ativo ? 'perigo' : ''}`} aria-label={`${c.ativo ? 'Inativar' : 'Reativar'} a conta ${c.login}`} onClick={async () => {
                  if (c.ativo && !window.confirm(`Inativar a conta "${c.login}"? A pessoa não conseguirá entrar.`)) return;
                  if (await executar(() => api('PATCH', `/acesso/usuarios/${c.id}`, { ativo: !c.ativo }))) await carregar();
                }}>{c.ativo ? 'Inativar' : 'Reativar'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>}
    </>
  );
}

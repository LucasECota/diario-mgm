import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Registro, type Usuario, type Vinculo } from '../api';
import { Selo, useAcao, valores } from '../comum';

interface Campo { nome: string; rotulo: string; tipo?: 'text' | 'number' | 'date'; opcoes?: [string, string][]; opcional?: boolean }

const ENTIDADES: Record<string, string> = {
  alunos: 'Alunos', professores: 'Professores', turmas: 'Turmas', disciplinas: 'Disciplinas', salas: 'Salas',
};

/** Compara nomes sem diferenciar acentos nem maiúsculas. */
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function campos(entidade: string, contas: Usuario[]): Campo[] {
  const nome: Campo = { nome: 'nome', rotulo: 'Nome' };
  switch (entidade) {
    case 'alunos':
      return [nome, { nome: 'dataNascimento', rotulo: 'Nascimento', tipo: 'date', opcional: true },
        { nome: 'responsavel', rotulo: 'Responsável', opcional: true }];
    case 'professores':
      return [nome, {
        nome: 'usuarioId', rotulo: 'Conta de acesso', opcional: true,
        opcoes: contas.filter((c) => c.papel === 'professor').map((c) => [String(c.id), c.login]),
      }];
    case 'turmas':
      return [nome, { nome: 'ano', rotulo: 'Ano letivo', tipo: 'number' },
        { nome: 'turno', rotulo: 'Turno', opcoes: [['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']] }];
    case 'salas':
      return [nome, { nome: 'capacidade', rotulo: 'Capacidade', tipo: 'number' }];
    default:
      return [nome];
  }
}

/** Converte o formulário no JSON da API (números como número; vazios omitidos). */
function corpoDe(dados: Record<string, string>) {
  return Object.fromEntries(Object.entries(dados)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => [k, ['ano', 'capacidade', 'usuarioId'].includes(k) ? Number(v) : v]));
}

export function Cadastros() {
  const [entidade, setEntidade] = useState('alunos');
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [editando, setEditando] = useState<Registro | null>(null);
  const [contas, setContas] = useState<Usuario[]>([]);
  const [busca, setBusca] = useState('');
  const { executar, mensagem } = useAcao();
  const termo = normalizar(busca);
  const filtrados = registros.filter((r) => normalizar(r.nome).includes(termo));

  const carregar = useCallback(() => executar(async () => {
    setRegistros(await api<Registro[]>('GET', `/${entidade}`));
    setContas(await api<Usuario[]>('GET', '/acesso/usuarios'));
  }), [entidade, executar]);

  useEffect(() => {
    setRegistros([]);
    setEditando(null);
    setBusca('');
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
        {campos(entidade, contas).map((c) => {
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
                <input name={c.nome} type={c.tipo ?? 'text'} defaultValue={inicial} required={!c.opcional} />
              )}
            </label>
          );
        })}
        <button type="submit">{editando ? 'Salvar alterações' : 'Cadastrar'}</button>
        {editando && <button type="button" onClick={() => setEditando(null)}>Cancelar</button>}
      </form>
      {mensagem}

      {registros.length > 0 && (
        <div className="filtro">
          <label>
            Buscar por nome
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Digite parte do nome" autoComplete="off" />
          </label>
          <span aria-live="polite">Mostrando {filtrados.length} de {registros.length}</span>
        </div>
      )}
      {filtrados.length > 0 && <div className="tabela rolavel" tabIndex={0} role="region" aria-label={`Lista de ${ENTIDADES[entidade].toLowerCase()}`}><table>
        <thead><tr><th>Nome</th><th>Situação</th><th className="acoes">Ações</th></tr></thead>
        <tbody>
          {filtrados.map((r) => (
            <tr key={r.id} className={r.ativo ? '' : 'inativo'}>
              <td>{r.nome}{entidade === 'turmas' && ` (${String(r.ano)})`}</td>
              <td><Selo texto={r.ativo ? 'ativo' : 'inativo'} /></td>
              <td className="acoes">
                <button className="pequeno" aria-label={`Editar ${r.nome}`} onClick={() => {
                  setEditando(r);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}>Editar</button>
                <button className={`pequeno ${r.ativo ? 'perigo' : ''}`} onClick={async () => {
                  if (r.ativo && !window.confirm(`Inativar "${r.nome}"? Nada é apagado e dá para reativar depois.`)) return;
                  if (await executar(() => api('PATCH', `/${entidade}/${r.id}`, { ativo: !r.ativo }))) await carregar();
                }}>{r.ativo ? 'Inativar' : 'Reativar'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>}
      {registros.length > 0 && filtrados.length === 0 && <p className="vazio">Nenhum nome encontrado para “{busca}”.</p>}
      {registros.length === 0 && <p className="vazio">Nenhum registro ainda. Use o formulário acima para cadastrar.</p>}
    </>
  );
}

export function Organizacao() {
  const [listas, setListas] = useState<Record<string, Registro[]>>({});
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const { executar, mensagem } = useAcao();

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
        {(listas[lista] ?? []).map((r) => (
          <option key={r.id} value={r.id}>{r.nome}{lista === 'turmas' && ` (${String(r.ano)})`}</option>
        ))}
      </select>
    </label>
  );

  const enviar = (caminho: string, sucesso: string) => async (evento: FormEvent<HTMLFormElement>) => {
    const corpo = Object.fromEntries(Object.entries(valores(evento)).map(([k, v]) => [k, Number(v)]));
    if (await executar(() => api('POST', caminho, corpo), sucesso)) {
      setVinculos(await api<Vinculo[]>('GET', '/vinculos'));
    }
  };

  return (
    <>
      {mensagem}
      <h3>Matricular aluno</h3>
      <form onSubmit={enviar('/matriculas', 'Matrícula registrada.')}>
        {escolha('alunoId', 'Aluno', 'alunos')}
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
      <ul className="lista">
        {vinculos.map((v) => (
          <li key={v.id}>
            <span>{v.turma} ({v.ano}) · {v.disciplina} · {v.professor}</span>
            <button className="pequeno perigo" onClick={async () => {
              if (!window.confirm(`Remover o vínculo de ${v.professor} com ${v.disciplina} na turma ${v.turma}?`)) return;
              if (await executar(() => api('PATCH', `/vinculos/${v.id}/inativar`))) await carregar();
            }}>Remover</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Contas() {
  const [contas, setContas] = useState<(Usuario & { ativo: boolean })[]>([]);
  const { executar, mensagem } = useAcao();
  const carregar = useCallback(
    () => executar(async () => setContas(await api('GET', '/acesso/usuarios'))), [executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <>
      <form onSubmit={async (evento) => {
        const formulario = evento.currentTarget;
        const corpo = valores(evento);
        if (await executar(() => api('POST', '/acesso/usuarios', corpo), 'Conta criada.')) {
          formulario.reset();
          await carregar();
        }
      }}>
        <label>Nome<input name="nome" required /></label>
        <label>Login<input name="login" required autoComplete="off" /></label>
        <label>Senha<input name="senha" type="password" required minLength={8} autoComplete="new-password" /><span className="dica">Mínimo de 8 caracteres</span></label>
        <label>Perfil
          <select name="papel">
            <option value="professor">Professor</option>
            <option value="gestao">Coordenação (gestão)</option>
          </select>
        </label>
        <button type="submit">Criar conta</button>
      </form>
      {mensagem}
      <ul className="lista">
        {contas.map((c) => (
          <li key={c.id}>
            <span>{c.nome} · {c.login} · {c.papel === 'gestao' ? 'Coordenação' : 'Professor'}</span>
            <Selo texto={c.ativo ? 'ativo' : 'inativo'} />
            <button className={`pequeno ${c.ativo ? 'perigo' : ''}`} onClick={async () => {
              if (c.ativo && !window.confirm(`Inativar a conta "${c.login}"? A pessoa não conseguirá entrar.`)) return;
              if (await executar(() => api('PATCH', `/acesso/usuarios/${c.id}`, { ativo: !c.ativo }))) await carregar();
            }}>{c.ativo ? 'Inativar' : 'Reativar'}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

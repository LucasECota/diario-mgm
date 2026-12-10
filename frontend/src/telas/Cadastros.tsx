import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, baixar, type Registro } from '../api';
import { Selo, useAcao, valores } from '../comum';
import { useFiltro } from '../filtro';
import { Icone } from '../icones';
import { anoLetivoAtual, ATIVOS, Categorias, FiltroSituacao, situacaoDe, useOrdenacao, type Valor } from '../listas';

interface Campo { nome: string; rotulo: string; tipo?: 'text' | 'number' | 'date' | 'password'; opcoes?: [string, string][]; opcional?: boolean; fixo?: string }

const ENTIDADES: Record<string, string> = {
  alunos: 'Alunos', turmas: 'Turmas', disciplinas: 'Disciplinas', salas: 'Salas',
};

function campos(entidade: string, turmas: Registro[], editando: Registro | null): Campo[] {
  const nome: Campo = { nome: 'nome', rotulo: 'Nome' };
  switch (entidade) {
    case 'alunos': {
      const dados: Campo[] = [nome, { nome: 'dataNascimento', rotulo: 'Nascimento', tipo: 'date', opcional: true },
        { nome: 'responsavel', rotulo: 'Responsável', opcional: true }];
      const ano = anoLetivoAtual(turmas);
      // A matrícula é uma por ano e não é apagada (RN07): quem já tem turma no ano só a vê.
      if (editando && ano && editando.turmaAno === ano) {
        return [...dados, { nome: 'turmaAtual', rotulo: 'Turma', fixo: `${String(editando.turma)} (${ano})` }];
      }
      if (editando && !editando.ativo) return dados;
      const opcoes = turmas.filter((t) => t.ativo && t.ano === ano)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
        .map((t): [string, string] => [String(t.id), `${t.nome} (${ano})`]);
      // Aluno novo já é matriculado; na edição, matricular quem está sem turma é opcional.
      return [...dados, { nome: 'turmaId', rotulo: 'Turma', opcoes, opcional: editando !== null }];
    }
    case 'turmas':
      return [nome, { nome: 'ano', rotulo: 'Ano letivo', tipo: 'number' },
        { nome: 'turno', rotulo: 'Turno', opcoes: Object.entries(TURNOS) },
        // As opções dependem do ano e do turno digitados: quem desenha é EscolhaDeSala.
        { nome: 'salaId', rotulo: 'Sala' }];
    case 'salas':
      return [nome, { nome: 'capacidade', rotulo: 'Capacidade', tipo: 'number' }];
    default:
      return [nome];
  }
}

const TURNOS: Record<string, string> = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

/** Pergunta feita antes de excluir, dizendo o que sai junto com o registro. */
const CONFIRMACAO: Record<string, (nome: string) => string> = {
  alunos: (n) => `Excluir o aluno "${n}"? A matrícula dele também será apagada.`,
  turmas: (n) => `Excluir a turma "${n}"? Os professores deixam de estar ligados a ela.`,
  disciplinas: (n) => `Excluir a disciplina "${n}"?`,
  salas: (n) => `Excluir a sala "${n}"?`,
};
const porNome = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

interface Coluna { chave: string; rotulo: string; valor: (r: Registro) => Valor; celula?: (r: Registro) => ReactNode }

function colunas(entidade: string, anoAtual: number, salas: Registro[]): Coluna[] {
  const nome: Coluna = { chave: 'nome', rotulo: 'Nome', valor: (r) => r.nome };
  const situacao: Coluna = {
    chave: 'situacao', rotulo: 'Situação', valor: situacaoDe, celula: (r) => <Selo texto={situacaoDe(r)} />,
  };
  const especificas: Record<string, Coluna[]> = {
    alunos: [{
      // Só a turma do ano atual: as anteriores ficam no histórico escolar.
      chave: 'turma', rotulo: 'Turma',
      valor: (r) => (r.turma && r.turmaAno === anoAtual ? String(r.turma) : null),
    }],
    turmas: [
      { chave: 'ano', rotulo: 'Ano letivo', valor: (r) => r.ano as number },
      { chave: 'turno', rotulo: 'Turno', valor: (r) => TURNOS[String(r.turno)] },
      { chave: 'sala', rotulo: 'Sala', valor: (r) => salas.find((s) => s.id === r.salaId)?.nome },
    ],
    salas: [{ chave: 'capacidade', rotulo: 'Capacidade', valor: (r) => r.capacidade as number }],
  };
  return [nome, ...(especificas[entidade] ?? []), situacao];
}

interface Grupo { valor: string; rotulo: string; contem: (r: Registro) => boolean }

/** Alunos separados pela turma do ano atual; a primeira categoria é a que abre. */
function gruposDeAlunos(alunos: Registro[], ano: number): Grupo[] {
  const turmas = [...new Map(alunos.filter((r) => r.turmaAno === ano).map((r) => [r.turmaId as number, String(r.turma)]))]
    .sort((a, b) => porNome(a[1], b[1]));
  return [
    ...turmas.map(([id, nome]) => ({ valor: String(id), rotulo: nome, contem: (r: Registro) => r.turmaId === id && r.turmaAno === ano })),
    { valor: 'sem', rotulo: 'Sem turma', contem: (r) => !ano || r.turmaAno !== ano },
    { valor: 'todos', rotulo: 'Todos', contem: () => true },
  ];
}

/**
 * Salas que podem receber a turma no ano letivo e turno escolhidos no formulário: as ativas que
 * nenhuma outra turma ativa ocupa. Na edição, a sala atual da turma continua na lista.
 */
function EscolhaDeSala({ salas, turmas, editando, ano, turno, valor }: {
  salas: Registro[]; turmas: Registro[]; editando: Registro | null; ano: number; turno: string; valor: string;
}) {
  const completo = ano >= 2000 && ano <= 2100 && turno !== '';
  const ocupadas = new Set(turmas
    .filter((t) => t.ativo && t.id !== editando?.id && t.ano === ano && t.turno === turno)
    .map((t) => t.salaId));
  const livres = !completo ? [] : salas
    .filter((s) => (s.ativo || s.id === editando?.salaId) && !ocupadas.has(s.id))
    .sort((a, b) => porNome(a.nome, b.nome));
  let vazio = editando ? 'Sem sala' : 'Escolha…';
  if (!completo) vazio = 'Escolha ano e turno antes';
  else if (livres.length === 0) vazio = 'Nenhuma sala livre neste ano e turno';

  return (
    // Se a sala escolhida deixa de estar livre ao mudar o ano ou o turno, a escolha volta ao vazio.
    <select name="salaId" required={!editando} value={livres.some((s) => String(s.id) === valor) ? valor : ''} onChange={() => {}}>
      <option value="">{vazio}</option>
      {livres.map((s) => <option key={s.id} value={s.id}>{s.nome} ({String(s.capacidade)} lugares)</option>)}
    </select>
  );
}

/** Converte o formulário no JSON da API (números como número; vazios omitidos). */
function corpoDe(dados: Record<string, string>) {
  return Object.fromEntries(Object.entries(dados)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => [k, ['ano', 'capacidade', 'turmaId', 'salaId'].includes(k) ? Number(v) : v]));
}

export function Cadastros() {
  const [entidade, setEntidade] = useState('alunos');
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [editando, setEditando] = useState<Registro | null>(null);
  const [turmas, setTurmas] = useState<Registro[]>([]);
  const [salas, setSalas] = useState<Registro[]>([]);
  // O que já foi mudado no formulário: a lista de salas depende do ano e do turno.
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const { executar, mensagem } = useAcao();
  const [categoria, setCategoria] = useState<string | null>(null);
  const [situacao, setSituacao] = useState('');
  // Na lista de turmas só entram as do ano atual; `registros` guarda todas, para saber as salas ocupadas.
  const anoAtual = anoLetivoAtual(entidade === 'turmas' ? registros : turmas);
  const visiveis = entidade === 'turmas' ? registros.filter((r) => r.ano === anoAtual) : registros;
  const anoDoFormulario = String(anoAtual || new Date().getFullYear());
  const lista = entidade === 'alunos' ? gruposDeAlunos(registros, anoAtual) : [];
  const grupo = lista.find((g) => g.valor === categoria) ?? lista[0];
  const daSituacao = (r: Registro) => !situacao || situacaoDe(r) === situacao;
  // A busca por nome vale para todas as categorias: quem procura nem sempre sabe a turma.
  const { filtrados, buscando, campo, nadaEncontrado, limpar } = useFiltro(visiveis, (r) => r.nome, 'Buscar por nome', {
    restringir: (r, comBusca) => daSituacao(r) && (comBusca || !grupo || grupo.contem(r)),
    extra: <FiltroSituacao valor={situacao} opcoes={ATIVOS} aoEscolher={setSituacao} />,
  });
  // O ano letivo já vem preenchido com o atual.
  const valorInicial = (nome: string) => {
    if (nome === 'turmaId') return ''; // a turma de um ano anterior não é opção
    return String(editando?.[nome] ?? (entidade === 'turmas' && nome === 'ano' ? anoDoFormulario : ''));
  };
  const noFormulario = (nome: string) => rascunho[nome] ?? valorInicial(nome);
  const tabela = colunas(entidade, anoAtual, salas);
  const { ordenar, cabecalho } = useOrdenacao(Object.fromEntries(tabela.map((c) => [c.chave, c.valor])), 'nome');

  const buscar = useCallback(async () => {
    setRegistros(await api<Registro[]>('GET', `/${entidade}`));
    if (entidade === 'alunos') setTurmas(await api<Registro[]>('GET', '/turmas'));
    if (entidade === 'turmas') setSalas(await api<Registro[]>('GET', '/salas'));
  }, [entidade]);
  const carregar = useCallback(() => executar(buscar), [buscar, executar]);

  useEffect(() => {
    setRegistros([]);
    setEditando(null);
    setCategoria(null);
    setSituacao('');
    limpar();
    void carregar();
  }, [carregar]);

  useEffect(() => setRascunho({}), [entidade, editando]);

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    const formulario = evento.currentTarget;
    const corpo: Record<string, unknown> = corpoDe(valores(evento));
    // Na edição, campo omitido mantém a sala; para tirá-la é preciso enviar nulo.
    if (entidade === 'turmas' && editando) corpo.salaId ??= null;
    // Recarrega dentro da mesma ação: uma segunda chamada a executar apagaria a mensagem de sucesso.
    await executar(async () => {
      if (editando && entidade === 'alunos') {
        const { turmaId, ...dados } = corpo;
        await api('PUT', `/alunos/${editando.id}`, dados);
        if (turmaId) await api('POST', '/matriculas', { alunoId: editando.id, turmaId });
      } else {
        await (editando ? api('PUT', `/${entidade}/${editando.id}`, corpo) : api('POST', `/${entidade}`, corpo));
      }
      formulario.reset();
      setRascunho({});
      setEditando(null);
      await buscar();
    }, editando ? 'Alterações salvas.' : 'Cadastro realizado.');
  }

  async function excluir(r: Registro) {
    if (!window.confirm(`${CONFIRMACAO[entidade](r.nome)}\n\nEssa ação não pode ser desfeita.`)) return;
    await executar(async () => {
      await api('DELETE', `/${entidade}/${r.id}`);
      if (editando?.id === r.id) setEditando(null);
      await buscar();
    }, `${r.nome}: cadastro excluído.`);
    // A mensagem (de sucesso ou de recusa) fica no alto da página.
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <nav className="sub">
        {Object.entries(ENTIDADES).map(([chave, rotulo]) => (
          <button key={chave} aria-pressed={chave === entidade} onClick={() => setEntidade(chave)}>{rotulo}</button>
        ))}
      </nav>

      <form
        key={`${entidade}-${editando?.id ?? 'novo'}`} onSubmit={salvar}
        onChange={(e) => {
          const { name, value } = e.target as unknown as HTMLInputElement;
          setRascunho((antes) => ({ ...antes, [name]: value }));
        }}
      >
        {campos(entidade, turmas, editando).map((c) => {
          const inicial = valorInicial(c.nome);
          return (
            <label key={c.nome}>
              {c.rotulo}
              {c.fixo ? (
                <input value={c.fixo} disabled />
              ) : c.nome === 'salaId' ? (
                <EscolhaDeSala
                  salas={salas} turmas={registros} editando={editando}
                  ano={Number(noFormulario('ano'))} turno={noFormulario('turno')} valor={noFormulario('salaId')}
                />
              ) : c.opcoes ? (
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
        <button type="submit"><Icone nome={editando ? 'salvar' : 'adicionar'} />{editando ? 'Salvar alterações' : 'Cadastrar'}</button>
        {editando && <button type="button" onClick={() => setEditando(null)}><Icone nome="cancelar" />Cancelar</button>}
      </form>
      {mensagem}

      {registros.length > 0 && lista.length > 0 && (
        <>
          <Categorias
            rotulo={anoAtual ? `Turmas de ${anoAtual}` : 'Turmas'} atual={buscando ? null : grupo.valor}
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
                <div>
                  {entidade === 'alunos' && Boolean(r.turma) && (
                    <button className="pequeno documento" aria-label={`Histórico escolar de ${r.nome}`} onClick={() => void executar(
                      () => baixar(`/documentos/historico?alunoId=${r.id}`, `histórico - ${r.nome}.pdf`),
                      'Histórico gerado. Confira os downloads do navegador.',
                    )}><Icone nome="documento" />Histórico</button>
                  )}
                  <button className="pequeno editar" aria-label={`Editar ${r.nome}`} onClick={() => {
                    setEditando(r);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}><Icone nome="editar" />Editar</button>
                  <button className={`pequeno ${r.ativo ? 'alerta' : 'positivo'}`} onClick={async () => {
                    if (r.ativo && !window.confirm(`Inativar "${r.nome}"? Nada é apagado e dá para reativar depois.`)) return;
                    await executar(async () => {
                      await api('PATCH', `/${entidade}/${r.id}`, { ativo: !r.ativo });
                      await buscar();
                    }, `${r.nome}: cadastro ${r.ativo ? 'inativado' : 'reativado'}.`);
                  }}><Icone nome={r.ativo ? 'bloquear' : 'reativar'} />{r.ativo ? 'Inativar' : 'Reativar'}</button>
                  <button className="pequeno perigo" aria-label={`Excluir ${r.nome}`} onClick={() => void excluir(r)}>
                    <Icone nome="excluir" />Excluir
                  </button>
                </div>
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

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Registro, type Usuario, type Vinculo } from '../api';
import { Selo, useAcao, valores } from '../comum';
import { useFiltro } from '../filtro';
import { Icone } from '../icones';
import { anoLetivoAtual, ATIVOS, Categorias, FiltroSituacao, situacaoDe, useOrdenacao } from '../listas';

type Conta = Usuario & { ativo: boolean };
type Aba = 'professores' | 'coordenacao';

/** Uma linha da tabela: um professor cadastrado, uma conta de coordenação ou uma conta de professor sem cadastro. */
interface Pessoa {
  chave: string;
  nome: string;
  funcao: string;
  /** Turmas do ano letivo atual em que o professor leciona. */
  turmas: string[];
  login: string;
  ativo: boolean;
  professor?: Registro;
  conta?: Conta;
}

interface Dados { professores: Registro[]; contas: Conta[]; disciplinas: Registro[]; turmas: Registro[]; vinculos: Vinculo[] }

/** Vínculos a criar e a remover quando o formulário do professor é salvo. */
interface MudancaDeTurmas { adicionar: NovoVinculo[]; remover: number[] }

/** Com transferir, a turma sai do professor que a tem hoje. */
interface NovoVinculo { turmaId: number; disciplinaId: number; transferir?: boolean }

/** Mesmo limite que a API aplica; várias disciplinas na mesma turma contam uma vez. */
const MAXIMO_DE_TURMAS = 6;
const TURNOS: Record<string, string> = { manha: 'manhã', tarde: 'tarde' };
const porNome = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

function professoresDe({ professores, contas, vinculos }: Dados): Pessoa[] {
  const cadastrados = professores.map((p): Pessoa => {
    const conta = contas.find((c) => c.id === p.usuarioId);
    return {
      chave: `professor-${p.id}`,
      nome: p.nome,
      funcao: ((p.disciplinas as string[] | undefined) ?? []).join(', '),
      turmas: [...new Set(vinculos.filter((v) => v.professorId === p.id).map((v) => v.turma))].sort(porNome),
      login: conta?.login ?? '',
      // Com o acesso bloqueado, a pessoa conta como inativa; reativar devolve os dois.
      ativo: p.ativo && (conta?.ativo ?? true),
      professor: p,
      conta,
    };
  });
  // Contas de professor sem cadastro continuam à vista, para poderem ser desativadas.
  const semCadastro = contas
    .filter((c) => c.papel === 'professor' && !professores.some((p) => p.usuarioId === c.id))
    .map((c): Pessoa => ({ chave: `conta-${c.id}`, nome: c.nome, funcao: '', turmas: [], login: c.login, ativo: c.ativo, conta: c }));
  return [...cadastrados, ...semCadastro];
}

const coordenadoresDe = ({ contas }: Dados): Pessoa[] => contas
  .filter((c) => c.papel === 'gestao')
  .map((c) => ({ chave: `conta-${c.id}`, nome: c.nome, funcao: 'Coordenação', turmas: [], login: c.login, ativo: c.ativo, conta: c }));

/** Cadastro de uma pessoa nova ou edição de um professor, conforme a aba aberta. */
function Formulario({ aba, professor, dados, aoEnviar, aoCancelar }: {
  aba: Aba; professor: Registro | null; dados: Dados;
  aoEnviar: (campos: Record<string, string>, turmas: MudancaDeTurmas) => void; aoCancelar: () => void;
}) {
  const { disciplinas, vinculos } = dados;
  const [disciplinaId, setDisciplinaId] = useState(String(professor?.disciplinaId ?? ''));
  // Só o que foi marcado ou desmarcado agora, por "turma-disciplina".
  const [marcadas, setMarcadas] = useState<Record<string, boolean>>({});
  const proprios = vinculos.filter((v) => v.professorId === professor?.id);
  // A disciplina escolhida e as outras que o professor já leciona, para nenhum vínculo ficar escondido.
  const lecionadas = [...new Set([...(disciplinaId ? [Number(disciplinaId)] : []), ...proprios.map((v) => v.disciplinaId)])];
  const ano = anoLetivoAtual(dados.turmas);
  const turmas = dados.turmas
    .filter((t) => t.ano === ano && (t.ativo || proprios.some((v) => v.turmaId === t.id)))
    .sort((a, b) => porNome(a.nome, b.nome));
  const vinculoDe = (turmaId: number, disciplina: number) => proprios.find((v) => v.turmaId === turmaId && v.disciplinaId === disciplina);
  const marcada = (turmaId: number, disciplina: number) => marcadas[`${turmaId}-${disciplina}`] ?? Boolean(vinculoDe(turmaId, disciplina));
  /** Vínculo de outro professor com essa turma e disciplina, se houver. */
  const deOutro = (turmaId: number, disciplina: number) =>
    vinculos.find((v) => v.turmaId === turmaId && v.disciplinaId === disciplina && v.professorId !== professor?.id);
  const nomeDaDisciplina = (id: number) => disciplinas.find((d) => d.id === id)?.nome;

  // Turmas distintas que o professor terá se o formulário for salvo como está.
  const escolhidas = new Set(turmas.filter((t) => lecionadas.some((d) => marcada(t.id, d))).map((t) => t.id));
  const noLimite = escolhidas.size >= MAXIMO_DE_TURMAS;
  // Turmas marcadas que hoje são de outro professor e mudam de mãos ao salvar.
  const transferencias = lecionadas.flatMap((disciplina) => turmas.flatMap((t) => {
    const outro = deOutro(t.id, disciplina);
    return outro && marcada(t.id, disciplina) ? [outro] : [];
  }));

  function marcar(turma: Registro, disciplina: number, quer: boolean) {
    const outro = deOutro(turma.id, disciplina);
    if (quer && outro && !window.confirm(
      `Transferir ${nomeDaDisciplina(disciplina)} do ${turma.nome} de ${outro.professor} para este professor?\n\nA mudança só vale depois de salvar.`,
    )) return;
    setMarcadas((antes) => ({ ...antes, [`${turma.id}-${disciplina}`]: quer }));
  }

  function mudancas(): MudancaDeTurmas {
    const resultado: MudancaDeTurmas = { adicionar: [], remover: [] };
    for (const disciplina of lecionadas) {
      for (const turma of turmas) {
        const vinculo = vinculoDe(turma.id, disciplina);
        const quer = marcada(turma.id, disciplina);
        if (quer && !vinculo) {
          resultado.adicionar.push({ turmaId: turma.id, disciplinaId: disciplina, transferir: Boolean(deOutro(turma.id, disciplina)) });
        }
        if (!quer && vinculo) resultado.remover.push(vinculo.id);
      }
    }
    return resultado;
  }

  // A disciplina atual continua na lista mesmo se tiver sido inativada, para não se perder ao salvar.
  const opcoes = disciplinas.filter((d) => d.ativo || d.id === professor?.disciplinaId);
  const titulo = professor ? `Editar ${professor.nome}` : aba === 'professores' ? 'Novo professor' : 'Novo coordenador';
  return (
    <section id="formulario-equipe" aria-labelledby="titulo-formulario">
      <h3 id="titulo-formulario">{titulo}</h3>
      <form onSubmit={(evento: FormEvent<HTMLFormElement>) => aoEnviar(valores(evento), mudancas())}>
        <label>Nome<input name="nome" required autoFocus autoComplete="off" defaultValue={professor?.nome} /></label>
        {aba === 'professores' && (
          <label>
            Disciplina
            <select
              name="disciplinaId" required={!professor || Boolean(professor.disciplinaId)}
              value={disciplinaId} onChange={(e) => setDisciplinaId(e.target.value)}
            >
              <option value="">Escolha…</option>
              {opcoes.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </select>
            {opcoes.length === 0 && <span className="dica">Antes, cadastre uma disciplina em Cadastros.</span>}
          </label>
        )}
        {!professor && (
          <>
            <label>Login de acesso<input name="login" required autoComplete="off" /></label>
            <label>
              Senha
              <input name="senha" type="password" required minLength={6} autoComplete="new-password" />
              <span className="dica">Mínimo de 6 caracteres</span>
            </label>
          </>
        )}
        {aba === 'professores' && lecionadas.length === 0 && (
          <p className="dica turmas-do-professor">Escolha a disciplina para marcar as turmas em que o professor leciona.</p>
        )}
        {aba === 'professores' && lecionadas.length > 0 && (
          <p className="dica turmas-do-professor" role="status">
            <strong>{escolhidas.size} de {MAXIMO_DE_TURMAS} turmas</strong>
            {noLimite && ' · limite atingido: para marcar outra turma, desmarque uma.'}
          </p>
        )}
        {aba === 'professores' && lecionadas.map((disciplina) => (
          <fieldset key={disciplina} className="turmas-do-professor">
            <legend>Turmas em que leciona {nomeDaDisciplina(disciplina)} ({ano || 'ano atual'})</legend>
            {turmas.length === 0 && <p className="dica">Antes, cadastre uma turma em Cadastros.</p>}
            <div>
              {turmas.map((t) => {
                const outro = deOutro(t.id, disciplina);
                const escolhida = marcada(t.id, disciplina);
                const semVaga = !escolhida && noLimite && !escolhidas.has(t.id);
                return (
                  <label key={t.id} className="marca">
                    <input
                      type="checkbox" disabled={semVaga} checked={escolhida}
                      onChange={(e) => marcar(t, disciplina, e.target.checked)}
                    />
                    <span>
                      {t.nome}{' '}
                      <span className="dica">
                        · {TURNOS[String(t.turno)]}
                        {outro && ` · ${escolhida ? 'sairá de' : 'hoje com'} ${outro.professor}`}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
        {aba === 'professores' && transferencias.length > 0 && (
          <div className="aviso turmas-do-professor" role="status">
            <strong>Ao salvar, serão transferidas para este professor:</strong>
            <ul>
              {transferencias.map((v) => <li key={v.id}>{v.disciplina} do {v.turma}, hoje com {v.professor}</li>)}
            </ul>
          </div>
        )}
        <div className="botoes">
          <button type="submit"><Icone nome={professor ? 'salvar' : 'adicionar'} />{professor ? 'Salvar alterações' : 'Cadastrar'}</button>
          <button type="button" onClick={aoCancelar}><Icone nome="cancelar" />Cancelar</button>
        </div>
      </form>
    </section>
  );
}

/** Quem trabalha na escola e entra no sistema: professores e coordenação. */
export function Equipe({ usuario }: { usuario: Usuario }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [aba, setAba] = useState<Aba>('professores');
  const adicionar = aba === 'professores' ? 'Adicionar professor(a)' : 'Adicionar coordenador(a)';
  // null: formulário fechado; 'novo': cadastro; um professor: edição.
  const [formulario, setFormulario] = useState<'novo' | Registro | null>(null);
  const [situacao, setSituacao] = useState('');
  const { executar, mensagem } = useAcao();

  const listas: Record<Aba, Pessoa[]> = {
    professores: dados ? professoresDe(dados) : [],
    coordenacao: dados ? coordenadoresDe(dados) : [],
  };
  const pessoas = listas[aba];
  const daSituacao = (p: Pessoa) => !situacao || situacaoDe(p) === situacao;
  const { filtrados, campo, nadaEncontrado, limpar } = useFiltro(pessoas, (p) => `${p.nome} ${p.login}`, 'Buscar por nome ou login', {
    restringir: daSituacao,
    extra: <FiltroSituacao valor={situacao} opcoes={ATIVOS} aoEscolher={setSituacao} />,
  });
  const { ordenar, cabecalho } = useOrdenacao<Pessoa>({
    nome: (p) => p.nome, funcao: (p) => p.funcao, turmas: (p) => p.turmas.length || null, login: (p) => p.login, situacao: situacaoDe,
  }, 'nome');

  const buscar = useCallback(async () => {
    const [professores, contas, disciplinas, turmas, vinculos] = await Promise.all([
      api<Registro[]>('GET', '/professores'),
      api<Conta[]>('GET', '/acesso/usuarios'),
      api<Registro[]>('GET', '/disciplinas'),
      api<Registro[]>('GET', '/turmas'),
      api<Vinculo[]>('GET', '/vinculos?atual=1'),
    ]);
    setDados({ professores, contas, disciplinas, turmas, vinculos });
  }, []);

  useEffect(() => {
    void executar(buscar);
  }, [executar, buscar]);

  /** Faz a alteração e recarrega na mesma ação, para a mensagem de sucesso não ser apagada. */
  const alterar = (acao: () => Promise<unknown>, sucesso: string, depois?: () => void) =>
    executar(async () => {
      await acao();
      depois?.();
      await buscar();
    }, sucesso);

  /** Salva o cadastro e depois as turmas; se elas falharem, avisa que o cadastro já foi salvo. */
  async function salvarProfessor(cadastro: () => Promise<Registro>, turmas: MudancaDeTurmas) {
    const professor = await cadastro();
    try {
      for (const id of turmas.remover) await api('PATCH', `/vinculos/${id}/inativar`);
      for (const vinculo of turmas.adicionar) await api('POST', '/vinculos', { ...vinculo, professorId: professor.id });
    } catch (e) {
      setFormulario(null);
      await buscar();
      throw new Error(
        `O cadastro de ${professor.nome} foi salvo, mas houve um erro nas turmas: ${(e as Error).message} `
        + 'Confira as turmas na lista e use Editar para completar o que faltou.',
      );
    }
  }

  function salvar(campos: Record<string, string>, turmas: MudancaDeTurmas) {
    const disciplinaId = campos.disciplinaId ? Number(campos.disciplinaId) : undefined;
    const fechar = () => setFormulario(null);
    if (formulario && formulario !== 'novo') {
      // O PUT substitui todos os campos: sem o usuarioId, o professor perderia a conta de acesso.
      const corpo = { nome: campos.nome, disciplinaId, usuarioId: formulario.usuarioId ?? undefined };
      void alterar(() => salvarProfessor(() => api<Registro>('PUT', `/professores/${formulario.id}`, corpo), turmas), 'Alterações salvas.', fechar);
    } else if (aba === 'professores') {
      void alterar(() => salvarProfessor(() => api<Registro>('POST', '/professores', { ...campos, disciplinaId }), turmas), 'Professor cadastrado.', fechar);
    } else {
      void alterar(() => api('POST', '/acesso/usuarios', { ...campos, papel: 'gestao' }), 'Coordenador cadastrado.', fechar);
    }
  }

  function alternarAtivo(p: Pessoa) {
    if (p.ativo && !window.confirm(`Desativar "${p.nome}"? A pessoa não conseguirá mais entrar no sistema. Dá para reativar depois.`)) return;
    const caminho = p.professor ? `/professores/${p.professor.id}` : `/acesso/usuarios/${p.conta!.id}`;
    void alterar(() => api('PATCH', caminho, { ativo: !p.ativo }), `${p.nome}: acesso ${p.ativo ? 'desativado' : 'reativado'}.`);
  }

  async function excluir(p: Pessoa) {
    const pergunta = p.professor
      ? `Excluir o professor "${p.nome}"? O login de acesso e a ligação com as turmas também serão apagados.`
      : `Excluir a conta de "${p.nome}" (login ${p.login})?`;
    if (!window.confirm(`${pergunta}\n\nEssa ação não pode ser desfeita.`)) return;
    const caminho = p.professor ? `/professores/${p.professor.id}` : `/acesso/usuarios/${p.conta!.id}`;
    await alterar(() => api('DELETE', caminho), `${p.nome}: cadastro excluído.`, () => {
      if (formulario !== 'novo' && formulario?.id === p.professor?.id) setFormulario(null);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <div className="barra-equipe">
        <Categorias
          rotulo="Função" atual={aba}
          opcoes={([['professores', 'Professores'], ['coordenacao', 'Coordenação']] as const).map(([valor, rotulo]) => ({
            valor, rotulo, total: listas[valor].filter(daSituacao).length,
          }))}
          aoEscolher={(valor) => { setAba(valor as Aba); setFormulario(null); limpar(); }}
        />
        <button
          type="button" className="principal" aria-expanded={formulario === 'novo'}
          aria-controls={formulario ? 'formulario-equipe' : undefined} onClick={() => setFormulario('novo')}
        >
          <Icone nome="adicionar" />{adicionar}
        </button>
      </div>

      {formulario && dados && (
        <Formulario
          key={`${aba}-${formulario === 'novo' ? 'novo' : formulario.id}`}
          aba={aba} professor={formulario === 'novo' ? null : formulario} dados={dados}
          aoEnviar={salvar} aoCancelar={() => setFormulario(null)}
        />
      )}
      {mensagem}

      {campo}
      {filtrados.length > 0 && (
        <div className="tabela rolavel" tabIndex={0} role="region" aria-label={aba === 'professores' ? 'Lista de professores' : 'Lista da coordenação'}>
          <table>
            <thead>
              <tr>
                {cabecalho('nome', 'Nome')}
                {cabecalho('funcao', aba === 'professores' ? 'Disciplina(s)' : 'Função')}
                {aba === 'professores' && cabecalho('turmas', 'Turmas')}
                {cabecalho('login', 'Login')}
                {cabecalho('situacao', 'Situação')}
                <th className="acoes">Ações</th>
              </tr>
            </thead>
            <tbody>
              {ordenar(filtrados).map((p) => {
                const propria = p.conta?.id === usuario.id;
                return (
                  <tr key={p.chave} className={p.ativo ? '' : 'inativo'}>
                    <td>{p.nome}{propria && <span className="dica"> (você)</span>}</td>
                    <td>{aba === 'professores' && !p.professor ? <Selo texto="sem cadastro" /> : (p.funcao || '—')}</td>
                    {aba === 'professores' && (
                      <td>{p.turmas.length === 0 ? '—' : <><strong>{p.turmas.length}</strong> <span className="dica">· {p.turmas.join(', ')}</span></>}</td>
                    )}
                    <td>{p.login || '—'}</td>
                    <td><Selo texto={situacaoDe(p)} /></td>
                    <td className="acoes">
                      <div>
                        {p.professor && (
                          <button className="pequeno editar" aria-label={`Editar ${p.nome}`} onClick={() => {
                            setFormulario(p.professor!);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}><Icone nome="editar" />Editar</button>
                        )}
                        <button
                          className={`pequeno ${p.ativo ? 'alerta' : 'positivo'}`} aria-label={`${p.ativo ? 'Desativar' : 'Reativar'} ${p.nome}`}
                          disabled={propria && p.ativo} title={propria && p.ativo ? 'Você não pode desativar a própria conta' : undefined}
                          onClick={() => alternarAtivo(p)}
                        ><Icone nome={p.ativo ? 'bloquear' : 'reativar'} />{p.ativo ? 'Desativar' : 'Reativar'}</button>
                        <button
                          className="pequeno perigo" aria-label={`Excluir ${p.nome}`}
                          disabled={propria} title={propria ? 'Você não pode excluir a própria conta' : undefined}
                          onClick={() => void excluir(p)}
                        ><Icone nome="excluir" />Excluir</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {nadaEncontrado}
      {dados && pessoas.length === 0 && <p className="vazio">Ninguém cadastrado ainda. Use “{adicionar}”.</p>}
    </>
  );
}

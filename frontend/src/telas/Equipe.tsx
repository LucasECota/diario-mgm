import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Registro, type Usuario } from '../api';
import { Selo, useAcao, valores } from '../comum';
import { useFiltro } from '../filtro';
import { ATIVOS, Categorias, FiltroSituacao, situacaoDe, useOrdenacao } from '../listas';

type Conta = Usuario & { ativo: boolean };
type Aba = 'professores' | 'coordenacao';

/** Uma linha da tabela: um professor cadastrado, uma conta de coordenação ou uma conta de professor sem cadastro. */
interface Pessoa {
  chave: string;
  nome: string;
  funcao: string;
  login: string;
  ativo: boolean;
  professor?: Registro;
  conta?: Conta;
}

interface Dados { professores: Registro[]; contas: Conta[]; disciplinas: Registro[] }

function professoresDe({ professores, contas }: Dados): Pessoa[] {
  const cadastrados = professores.map((p): Pessoa => {
    const conta = contas.find((c) => c.id === p.usuarioId);
    return {
      chave: `professor-${p.id}`,
      nome: p.nome,
      funcao: ((p.disciplinas as string[] | undefined) ?? []).join(', '),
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
    .map((c): Pessoa => ({ chave: `conta-${c.id}`, nome: c.nome, funcao: '', login: c.login, ativo: c.ativo, conta: c }));
  return [...cadastrados, ...semCadastro];
}

const coordenadoresDe = ({ contas }: Dados): Pessoa[] => contas
  .filter((c) => c.papel === 'gestao')
  .map((c) => ({ chave: `conta-${c.id}`, nome: c.nome, funcao: 'Coordenação', login: c.login, ativo: c.ativo, conta: c }));

/** Cadastro de uma pessoa nova ou edição de um professor, conforme a aba aberta. */
function Formulario({ aba, professor, disciplinas, aoEnviar, aoCancelar }: {
  aba: Aba; professor: Registro | null; disciplinas: Registro[];
  aoEnviar: (dados: Record<string, string>) => void; aoCancelar: () => void;
}) {
  // A disciplina atual continua na lista mesmo se tiver sido inativada, para não se perder ao salvar.
  const opcoes = disciplinas.filter((d) => d.ativo || d.id === professor?.disciplinaId);
  const titulo = professor ? `Editar ${professor.nome}` : aba === 'professores' ? 'Novo professor' : 'Novo coordenador';
  return (
    <section id="formulario-equipe" aria-labelledby="titulo-formulario">
      <h3 id="titulo-formulario">{titulo}</h3>
      <form onSubmit={(evento: FormEvent<HTMLFormElement>) => aoEnviar(valores(evento))}>
        <label>Nome<input name="nome" required autoFocus autoComplete="off" defaultValue={professor?.nome} /></label>
        {aba === 'professores' && (
          <label>
            Disciplina
            <select name="disciplinaId" required={!professor || Boolean(professor.disciplinaId)} defaultValue={String(professor?.disciplinaId ?? '')}>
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
        <div className="botoes">
          <button type="submit">{professor ? 'Salvar alterações' : 'Cadastrar'}</button>
          <button type="button" onClick={aoCancelar}>Cancelar</button>
        </div>
      </form>
    </section>
  );
}

/** Quem trabalha na escola e entra no sistema: professores e coordenação. */
export function Equipe({ usuario }: { usuario: Usuario }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [aba, setAba] = useState<Aba>('professores');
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
    nome: (p) => p.nome, funcao: (p) => p.funcao, login: (p) => p.login, situacao: situacaoDe,
  }, 'nome');

  const buscar = useCallback(async () => {
    const [professores, contas, disciplinas] = await Promise.all([
      api<Registro[]>('GET', '/professores'),
      api<Conta[]>('GET', '/acesso/usuarios'),
      api<Registro[]>('GET', '/disciplinas'),
    ]);
    setDados({ professores, contas, disciplinas });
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

  function salvar(campos: Record<string, string>) {
    const disciplinaId = campos.disciplinaId ? Number(campos.disciplinaId) : undefined;
    const fechar = () => setFormulario(null);
    if (formulario && formulario !== 'novo') {
      // O PUT substitui todos os campos: sem o usuarioId, o professor perderia a conta de acesso.
      const corpo = { nome: campos.nome, disciplinaId, usuarioId: formulario.usuarioId ?? undefined };
      void alterar(() => api('PUT', `/professores/${formulario.id}`, corpo), 'Alterações salvas.', fechar);
    } else if (aba === 'professores') {
      void alterar(() => api('POST', '/professores', { ...campos, disciplinaId }), 'Professor cadastrado.', fechar);
    } else {
      void alterar(() => api('POST', '/acesso/usuarios', { ...campos, papel: 'gestao' }), 'Coordenador cadastrado.', fechar);
    }
  }

  function alternarAtivo(p: Pessoa) {
    if (p.ativo && !window.confirm(`Desativar "${p.nome}"? A pessoa não conseguirá mais entrar no sistema. Dá para reativar depois.`)) return;
    const caminho = p.professor ? `/professores/${p.professor.id}` : `/acesso/usuarios/${p.conta!.id}`;
    void alterar(() => api('PATCH', caminho, { ativo: !p.ativo }), `${p.nome}: acesso ${p.ativo ? 'desativado' : 'reativado'}.`);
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
          + Adicionar pessoa
        </button>
      </div>

      {formulario && (
        <Formulario
          key={`${aba}-${formulario === 'novo' ? 'novo' : formulario.id}`}
          aba={aba} professor={formulario === 'novo' ? null : formulario} disciplinas={dados?.disciplinas ?? []}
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
                    <td>{p.login || '—'}</td>
                    <td><Selo texto={situacaoDe(p)} /></td>
                    <td className="acoes">
                      {p.professor && (
                        <button className="pequeno" aria-label={`Editar ${p.nome}`} onClick={() => {
                          setFormulario(p.professor!);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}>Editar</button>
                      )}
                      <button
                        className={`pequeno ${p.ativo ? 'perigo' : ''}`} aria-label={`${p.ativo ? 'Desativar' : 'Reativar'} ${p.nome}`}
                        disabled={propria && p.ativo} title={propria && p.ativo ? 'Você não pode desativar a própria conta' : undefined}
                        onClick={() => alternarAtivo(p)}
                      >{p.ativo ? 'Desativar' : 'Reativar'}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {nadaEncontrado}
      {dados && pessoas.length === 0 && <p className="vazio">Ninguém cadastrado ainda. Use “Adicionar pessoa”.</p>}
    </>
  );
}

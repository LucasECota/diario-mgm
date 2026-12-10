// Interface do módulo Cadastro usada pelas rotas e pelos outros módulos.
import { ErroConflito, ErroNaoEncontrado, ErroPermissao, ErroValidacao } from '../../../erros';
import { inteiro, objeto } from '../../../validacao';
import type { Usuario } from '../../acesso/dominio/usuario';
import type { AcessoServico } from '../../acesso/servicos/acessoServico';
import { ENTIDADES, type Entidade } from '../dominio/entidades';
import { cabeMaisUmaTurma, MAXIMO_DE_TURMAS_POR_PROFESSOR } from '../dominio/vinculo';
import type { CadastroRepositorio, Registro } from '../repositorio/cadastroRepositorio';

const NOMES_DOS_TURNOS: Record<string, string> = { manha: 'manhã', tarde: 'tarde' };

export class CadastroServico {
  constructor(
    private readonly repositorio: CadastroRepositorio,
    private readonly acesso: AcessoServico,
  ) {}

  /** A listagem traz o que a tela usa para separar por categoria: turma do aluno e disciplinas do professor. */
  listar(entidade: Entidade) {
    if (entidade === 'alunos') return this.repositorio.listarAlunosComTurma();
    if (entidade === 'professores') return this.repositorio.listarProfessoresComDisciplinas();
    return this.repositorio.listar(entidade);
  }

  async buscar(entidade: Entidade, id: number): Promise<Registro> {
    const registro = await this.repositorio.buscar(entidade, id);
    if (!registro) throw new ErroNaoEncontrado(`Registro ${id} não encontrado em ${entidade}.`);
    return registro;
  }

  private async buscarAtivo(entidade: Entidade, id: number): Promise<Registro> {
    const registro = await this.buscar(entidade, id);
    if (!registro.ativo) throw new ErroConflito(`O registro ${id} de ${entidade} está inativo.`);
    return registro;
  }

  async criar(entidade: Entidade, entrada: unknown) {
    const dados = ENTIDADES[entidade](entrada);
    if (entidade === 'professores' && !dados.usuario_id) {
      // Conferida antes de criar a conta, para um cadastro recusado não deixar login sem professor.
      if (dados.disciplina_id && !(await this.repositorio.buscar('disciplinas', dados.disciplina_id as number))) {
        throw new ErroValidacao('A disciplina escolhida não existe.');
      }
      return this.repositorio.inserir(entidade, { ...dados, usuario_id: await this.criarContaDoProfessor(entrada, dados.nome as string) });
    }
    if (entidade === 'alunos') return this.criarAluno(entrada, dados);
    if (entidade === 'turmas' && dados.sala_id) {
      await this.exigirSalaDisponivel(dados.sala_id as number, dados.ano as number, dados.turno as string);
    }
    return this.repositorio.inserir(entidade, dados);
  }

  /** A sala precisa existir, estar ativa e não ter outra turma ativa no mesmo ano letivo e turno. */
  private async exigirSalaDisponivel(salaId: number, ano: number, turno: string, turmaId?: number, saida = 'Escolha outra sala.') {
    const sala = await this.repositorio.buscar('salas', salaId);
    if (!sala) throw new ErroValidacao('A sala escolhida não existe.');
    if (!sala.ativo) throw new ErroConflito(`A sala "${String(sala.nome)}" está inativa. ${saida}`);
    const ocupante = await this.repositorio.turmaNaSala(salaId, ano, turno, turmaId);
    if (ocupante) {
      throw new ErroConflito(
        `A sala "${String(sala.nome)}" já está ocupada pela turma "${ocupante.nome}" no turno da ${NOMES_DOS_TURNOS[turno]} em ${ano}. ${saida}`,
      );
    }
  }

  /** Todo aluno nasce matriculado. A turma é conferida antes, para não sobrar aluno sem matrícula. */
  private async criarAluno(entrada: unknown, dados: object) {
    const { turmaId } = objeto(entrada);
    if (turmaId === undefined || turmaId === null || turmaId === '') {
      throw new ErroValidacao('Escolha a turma do aluno: não dá para cadastrar um aluno sem turma.');
    }
    const turma = await this.buscarAtivo('turmas', inteiro(turmaId, 'turma'));
    const aluno = await this.repositorio.inserir('alunos', dados);
    await this.repositorio.inserirMatricula(aluno.id, turma.id, turma.ano as number);
    return aluno;
  }

  /** Todo professor novo precisa de acesso: a conta é criada junto com o cadastro. */
  private async criarContaDoProfessor(entrada: unknown, nome: string): Promise<number> {
    const { login, senha } = objeto(entrada);
    if (!login || !senha) throw new ErroValidacao('Informe o login e a senha de acesso do professor.');
    return (await this.acesso.criarConta({ login, senha, nome, papel: 'professor' })).id;
  }

  async editar(entidade: Entidade, id: number, entrada: unknown) {
    const atual = await this.buscar(entidade, id);
    const dados = ENTIDADES[entidade](entrada);
    if (entidade === 'turmas') await this.conferirSalaNaEdicao(atual, dados);
    await this.repositorio.atualizar(entidade, id, dados);
    return this.buscar(entidade, id);
  }

  private async conferirSalaNaEdicao(atual: Registro, dados: Record<string, string | number | null>) {
    const salaId = (dados.sala_id === undefined ? atual.salaId : dados.sala_id) as number | null;
    if (salaId === null) return;
    const mudouSala = salaId !== atual.salaId;
    const mudouHorario = dados.ano !== atual.ano || dados.turno !== atual.turno;
    // Quem não muda de sala nem de horário continua onde está, mesmo que a sala tenha sido inativada.
    if (!mudouSala && !mudouHorario) return;
    // Turma inativa não ocupa sala: a disponibilidade é conferida na reativação.
    if (!atual.ativo) {
      if (mudouSala && !(await this.repositorio.buscar('salas', salaId))?.ativo) {
        throw new ErroValidacao('A sala escolhida não existe ou está inativa.');
      }
      return;
    }
    await this.exigirSalaDisponivel(salaId, dados.ano as number, dados.turno as string, atual.id);
  }

  async definirAtivo(entidade: Entidade, id: number, ativo: unknown, autor: Usuario) {
    if (typeof ativo !== 'boolean') throw new ErroValidacao('O campo ativo deve ser verdadeiro ou falso.');
    const registro = await this.buscar(entidade, id);
    // Enquanto a turma esteve inativa, a sala dela pode ter sido ocupada ou inativada.
    if (entidade === 'turmas' && ativo && !registro.ativo && registro.salaId) {
      await this.exigirSalaDisponivel(registro.salaId as number, registro.ano as number, registro.turno as string, id,
        'Edite a turma, escolha outra sala e reative de novo.');
    }
    // Desativar um professor também bloqueia o acesso dele ao sistema (e reativar devolve).
    if (entidade === 'professores' && registro.usuarioId) {
      await this.acesso.definirAtivo(registro.usuarioId as number, ativo, autor);
    }
    await this.repositorio.atualizar(entidade, id, { ativo });
    return this.buscar(entidade, id);
  }

  /** RN07: uma matrícula por aluno e ano letivo, nunca apagada. */
  async matricular(entrada: unknown): Promise<void> {
    const e = objeto(entrada);
    const alunoId = inteiro(e.alunoId, 'aluno');
    const turma = await this.buscarAtivo('turmas', inteiro(e.turmaId, 'turma'));
    await this.buscarAtivo('alunos', alunoId);
    const ano = turma.ano as number;
    if (await this.repositorio.matriculaDoAno(alunoId, ano)) {
      throw new ErroConflito(`O aluno já tem matrícula em ${ano}.`);
    }
    await this.repositorio.inserirMatricula(alunoId, turma.id, ano);
  }

  async listarTurma(turmaId: number) {
    await this.buscar('turmas', turmaId);
    return this.repositorio.alunosDaTurma(turmaId);
  }

  matriculasDoAluno(alunoId: number) {
    return this.repositorio.matriculasDoAluno(alunoId);
  }

  /** Turma e disciplina têm um professor só. Com transferir: true, ela passa do atual para o indicado. */
  async vincular(entrada: unknown) {
    const e = objeto(entrada);
    const turma = await this.buscarAtivo('turmas', inteiro(e.turmaId, 'turma'));
    const disciplina = await this.buscarAtivo('disciplinas', inteiro(e.disciplinaId, 'disciplina'));
    const professor = await this.buscarAtivo('professores', inteiro(e.professorId, 'professor'));
    const atual = await this.repositorio.vinculoAtivo(turma.id, disciplina.id);
    if (atual && (e.transferir !== true || atual.professorId === professor.id)) {
      throw new ErroConflito('Essa turma já tem professor para essa disciplina.');
    }
    const ano = turma.ano as number;
    if (!cabeMaisUmaTurma(await this.repositorio.turmasDoProfessor(professor.id, ano), turma.id)) {
      throw new ErroConflito(
        `${String(professor.nome)} já leciona em ${MAXIMO_DE_TURMAS_POR_PROFESSOR} turmas em ${ano}, que é o máximo por professor. Retire uma turma ou escolha outro professor.`,
      );
    }
    if (!atual) return { id: await this.repositorio.inserirVinculo(turma.id, disciplina.id, professor.id) };
    // Notas e chamadas já registradas não mudam: só passa a ser outro quem leciona daqui em diante.
    return { id: await this.repositorio.transferirVinculo(atual.id, turma.id, disciplina.id, professor.id) };
  }

  async desvincular(id: number) {
    if (!(await this.repositorio.inativarVinculo(id))) throw new ErroNaoEncontrado();
  }

  /** Gestão vê todos os vínculos; professor, só os seus. */
  async vinculosDe(usuario: Usuario, somenteAnoAtual = false) {
    if (usuario.papel === 'gestao') return this.repositorio.listarVinculos({ somenteAnoAtual });
    const professor = await this.repositorio.professorDoUsuario(usuario.id);
    return professor ? this.repositorio.listarVinculos({ professorId: professor.id, somenteAnoAtual }) : [];
  }

  /** O professor só atua nas próprias turmas e disciplinas; a gestão atua em todas. */
  async exigirAtuacao(usuario: Usuario, turmaId: number, disciplinaId: number): Promise<{ professorId: number }> {
    const vinculo = await this.repositorio.vinculoAtivo(turmaId, disciplinaId);
    if (!vinculo) throw new ErroValidacao('Não há professor vinculado a essa turma e disciplina.');
    if (usuario.papel !== 'gestao') {
      const professor = await this.repositorio.professorDoUsuario(usuario.id);
      if (professor?.id !== vinculo.professorId) {
        throw new ErroPermissao('Essa turma e disciplina não são suas.');
      }
    }
    return { professorId: vinculo.professorId };
  }
}

// Interface do módulo Cadastro usada pelas rotas e pelos outros módulos.
import { ErroConflito, ErroNaoEncontrado, ErroPermissao, ErroValidacao } from '../../../erros';
import { inteiro, objeto } from '../../../validacao';
import type { Usuario } from '../../acesso/dominio/usuario';
import type { AcessoServico } from '../../acesso/servicos/acessoServico';
import { ENTIDADES, type Entidade } from '../dominio/entidades';
import type { CadastroRepositorio, Registro } from '../repositorio/cadastroRepositorio';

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
      return this.repositorio.inserir(entidade, { ...dados, usuario_id: await this.criarContaDoProfessor(entrada, dados.nome as string) });
    }
    if (entidade === 'alunos') return this.criarAluno(entrada, dados);
    return this.repositorio.inserir(entidade, dados);
  }

  /** Com turmaId, o aluno já nasce matriculado. A turma é conferida antes, para não sobrar aluno sem matrícula. */
  private async criarAluno(entrada: unknown, dados: object) {
    const { turmaId } = objeto(entrada);
    const turma = turmaId === undefined ? null : await this.buscarAtivo('turmas', inteiro(turmaId, 'turma'));
    const aluno = await this.repositorio.inserir('alunos', dados);
    if (turma) await this.repositorio.inserirMatricula(aluno.id, turma.id, turma.ano as number);
    return aluno;
  }

  /** Todo professor novo precisa de acesso: a conta é criada junto com o cadastro. */
  private async criarContaDoProfessor(entrada: unknown, nome: string): Promise<number> {
    const { login, senha } = objeto(entrada);
    if (!login || !senha) throw new ErroValidacao('Informe o login e a senha de acesso do professor.');
    return (await this.acesso.criarConta({ login, senha, nome, papel: 'professor' })).id;
  }

  async editar(entidade: Entidade, id: number, entrada: unknown) {
    await this.buscar(entidade, id);
    await this.repositorio.atualizar(entidade, id, ENTIDADES[entidade](entrada));
    return this.buscar(entidade, id);
  }

  async definirAtivo(entidade: Entidade, id: number, ativo: unknown, autor: Usuario) {
    if (typeof ativo !== 'boolean') throw new ErroValidacao('O campo ativo deve ser verdadeiro ou falso.');
    const registro = await this.buscar(entidade, id);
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

  async vincular(entrada: unknown) {
    const e = objeto(entrada);
    const turma = await this.buscarAtivo('turmas', inteiro(e.turmaId, 'turma'));
    const disciplina = await this.buscarAtivo('disciplinas', inteiro(e.disciplinaId, 'disciplina'));
    const professor = await this.buscarAtivo('professores', inteiro(e.professorId, 'professor'));
    if (await this.repositorio.vinculoAtivo(turma.id, disciplina.id)) {
      throw new ErroConflito('Essa turma já tem professor para essa disciplina.');
    }
    return { id: await this.repositorio.inserirVinculo(turma.id, disciplina.id, professor.id) };
  }

  async desvincular(id: number) {
    if (!(await this.repositorio.inativarVinculo(id))) throw new ErroNaoEncontrado();
  }

  /** Gestão vê todos os vínculos; professor, só os seus. */
  async vinculosDe(usuario: Usuario) {
    if (usuario.papel === 'gestao') return this.repositorio.listarVinculos({});
    const professor = await this.repositorio.professorDoUsuario(usuario.id);
    return professor ? this.repositorio.listarVinculos({ professorId: professor.id }) : [];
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

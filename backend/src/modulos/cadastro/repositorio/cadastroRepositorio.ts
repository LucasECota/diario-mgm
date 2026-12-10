import type { Knex } from 'knex';
import type { Entidade } from '../dominio/entidades';

export type Registro = Record<string, unknown> & { id: number; ativo: boolean };

const camel = (linha: Record<string, unknown>): Registro =>
  Object.fromEntries(
    Object.entries(linha).map(([k, v]) => [k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()), v]),
  ) as Registro;

/** Único ponto do módulo Cadastro que fala com o banco (cadastros gerais). */
export class CadastroRepositorio {
  constructor(private readonly db: Knex) {}

  private consulta(entidade: Entidade) {
    const colunas: unknown[] = ['*'];
    if (entidade === 'alunos') colunas.push(this.db.raw("to_char(data_nascimento, 'YYYY-MM-DD') as data_nascimento"));
    return this.db(entidade).select(colunas as string[]);
  }

  async listar(entidade: Entidade): Promise<Registro[]> {
    return (await this.consulta(entidade).orderBy('nome').orderBy('id')).map(camel);
  }

  /** Alunos com a turma da matrícula mais recente (nula para quem nunca foi matriculado). */
  async listarAlunosComTurma(): Promise<Registro[]> {
    const [alunos, matriculas] = await Promise.all([
      this.listar('alunos'),
      this.db('matriculas as m')
        .join('turmas as t', 't.id', 'm.turma_id')
        .distinctOn('m.aluno_id')
        .select('m.aluno_id as alunoId', 't.id as turmaId', 't.nome as turma', 'm.ano as turmaAno')
        .orderBy([{ column: 'm.aluno_id' }, { column: 'm.ano', order: 'desc' }]),
    ]);
    const porAluno = new Map(matriculas.map(({ alunoId, ...turma }) => [alunoId, turma]));
    return alunos.map((a) => ({ ...a, ...(porAluno.get(a.id) ?? { turmaId: null, turma: null, turmaAno: null }) }));
  }

  /** Professores com a disciplina do cadastro e as dos vínculos ativos, em ordem alfabética. */
  async listarProfessoresComDisciplinas(): Promise<Registro[]> {
    const [professores, cadastradas, vinculos] = await Promise.all([
      this.listar('professores'),
      this.listar('disciplinas'),
      this.db('vinculos as v')
        .join('disciplinas as d', 'd.id', 'v.disciplina_id')
        .where('v.ativo', true)
        .distinct('v.professor_id as professorId', 'd.nome as disciplina')
        .orderBy('disciplina'),
    ]);
    return professores.map((p) => {
      const propria = cadastradas.filter((d) => d.id === p.disciplinaId).map((d) => d.nome as string);
      const dosVinculos = vinculos.filter((v) => v.professorId === p.id).map((v) => v.disciplina as string);
      return { ...p, disciplinas: [...new Set([...propria, ...dosVinculos])].sort((a, b) => a.localeCompare(b, 'pt-BR')) };
    });
  }

  async buscar(entidade: Entidade, id: number): Promise<Registro | undefined> {
    const linha = await this.consulta(entidade).where({ id }).first();
    return linha && camel(linha);
  }

  async inserir(entidade: Entidade, dados: object): Promise<Registro> {
    const [{ id }] = await this.db(entidade).insert(dados).returning('id');
    return (await this.buscar(entidade, id))!;
  }

  async atualizar(entidade: Entidade, id: number, dados: object): Promise<boolean> {
    return (await this.db(entidade).where({ id }).update(dados)) > 0;
  }

  /** Turma ativa que ocupa a sala naquele ano letivo e turno, sem contar a própria turma. */
  async turmaNaSala(salaId: number, ano: number, turno: string, excetoId?: number): Promise<{ nome: string } | undefined> {
    const consulta = this.db('turmas').where({ sala_id: salaId, ano, turno, ativo: true });
    if (excetoId !== undefined) consulta.whereNot('id', excetoId);
    return consulta.first('nome');
  }

  async matriculaDoAno(alunoId: number, ano: number) {
    return this.db('matriculas').where({ aluno_id: alunoId, ano }).first();
  }

  async inserirMatricula(alunoId: number, turmaId: number, ano: number) {
    await this.db('matriculas').insert({ aluno_id: alunoId, turma_id: turmaId, ano });
  }

  /** Turmas em que o aluno esteve, da mais antiga à atual (RN07). */
  async matriculasDoAluno(alunoId: number): Promise<{ turmaId: number; turma: string; ano: number }[]> {
    return this.db('matriculas as m')
      .join('turmas as t', 't.id', 'm.turma_id')
      .where('m.aluno_id', alunoId)
      .select('t.id as turmaId', 't.nome as turma', 'm.ano')
      .orderBy('m.ano');
  }

  async alunosDaTurma(turmaId: number): Promise<{ id: number; nome: string }[]> {
    return this.db('matriculas as m')
      .join('alunos as a', 'a.id', 'm.aluno_id')
      .where({ 'm.turma_id': turmaId, 'a.ativo': true })
      .select('a.id', 'a.nome')
      .orderBy('a.nome');
  }

  async professorDoUsuario(usuarioId: number): Promise<{ id: number } | undefined> {
    return this.db('professores').where({ usuario_id: usuarioId, ativo: true }).first('id');
  }

  /** Com somenteAnoAtual, só as turmas do ano letivo mais recente. */
  async listarVinculos(filtro: { professorId?: number; somenteAnoAtual?: boolean }): Promise<Vinculo[]> {
    const consulta = this.db('vinculos as v')
      .join('turmas as t', 't.id', 'v.turma_id')
      .join('disciplinas as d', 'd.id', 'v.disciplina_id')
      .join('professores as p', 'p.id', 'v.professor_id')
      .where('v.ativo', true)
      .select('v.id', 'v.turma_id as turmaId', 'v.disciplina_id as disciplinaId', 'v.professor_id as professorId',
        't.nome as turma', 't.ano', 'd.nome as disciplina', 'p.nome as professor')
      .orderBy([{ column: 't.ano', order: 'desc' }, { column: 't.nome' }, { column: 'd.nome' }]);
    if (filtro.professorId !== undefined) consulta.where('v.professor_id', filtro.professorId);
    if (filtro.somenteAnoAtual) consulta.where('t.ano', this.db('turmas').max('ano'));
    return consulta;
  }

  /** Turmas daquele ano letivo em que o professor tem vínculo ativo, sem repetição. */
  async turmasDoProfessor(professorId: number, ano: number): Promise<number[]> {
    const linhas = await this.db('vinculos as v')
      .join('turmas as t', 't.id', 'v.turma_id')
      .where({ 'v.professor_id': professorId, 'v.ativo': true, 't.ano': ano })
      .distinct('v.turma_id as turmaId');
    return linhas.map((l) => l.turmaId as number);
  }

  async vinculoAtivo(turmaId: number, disciplinaId: number): Promise<{ id: number; professorId: number } | undefined> {
    return this.db('vinculos')
      .where({ turma_id: turmaId, disciplina_id: disciplinaId, ativo: true })
      .first('id', 'professor_id as professorId');
  }

  /** Inativa o vínculo anterior e cria o novo na mesma transação: ou os dois acontecem, ou nenhum. */
  async transferirVinculo(anteriorId: number, turmaId: number, disciplinaId: number, professorId: number): Promise<number> {
    return this.db.transaction(async (trx) => {
      await trx('vinculos').where({ id: anteriorId }).update({ ativo: false });
      return this.inserirVinculo(turmaId, disciplinaId, professorId, trx);
    });
  }

  async inserirVinculo(turmaId: number, disciplinaId: number, professorId: number, db: Knex = this.db): Promise<number> {
    const [{ id }] = await db('vinculos')
      .insert({ turma_id: turmaId, disciplina_id: disciplinaId, professor_id: professorId })
      .returning('id');
    return id;
  }

  async inativarVinculo(id: number): Promise<boolean> {
    return (await this.db('vinculos').where({ id }).update({ ativo: false })) > 0;
  }

  // ---------- Exclusão de cadastro feito por engano (sempre dentro de uma transação) ----------

  /** Trava a linha até o fim da transação: nada novo passa a apontar para ela nesse meio tempo. */
  async bloquear(entidade: Entidade, id: number, trx: unknown): Promise<Registro | undefined> {
    const linha = await (trx as Knex)(entidade).where({ id }).forUpdate().first();
    return linha && camel(linha);
  }

  async contarMatriculas(filtro: { alunoId: number } | { turmaId: number }, trx: unknown): Promise<number> {
    const onde = 'alunoId' in filtro ? { aluno_id: filtro.alunoId } : { turma_id: filtro.turmaId };
    return (await (trx as Knex)('matriculas').where(onde).select('id')).length;
  }

  /** Professores que a lecionam e vínculos com turmas, mesmo os já inativados. */
  async disciplinaEmUso(id: number, trx: unknown): Promise<boolean> {
    const db = trx as Knex;
    return Boolean((await db('professores').where({ disciplina_id: id }).first('id'))
      ?? (await db('vinculos').where({ disciplina_id: id }).first('id')));
  }

  async salaEmUso(id: number, trx: unknown): Promise<boolean> {
    return Boolean(await (trx as Knex)('turmas').where({ sala_id: id }).first('id'));
  }

  async contaDeProfessor(usuarioId: number, trx: unknown): Promise<boolean> {
    return Boolean(await (trx as Knex)('professores').where({ usuario_id: usuarioId }).first('id'));
  }

  async excluirMatriculas(alunoId: number, trx: unknown): Promise<void> {
    await (trx as Knex)('matriculas').where({ aluno_id: alunoId }).delete();
  }

  async excluirVinculos(filtro: { turmaId: number } | { professorId: number }, trx: unknown): Promise<void> {
    const onde = 'turmaId' in filtro ? { turma_id: filtro.turmaId } : { professor_id: filtro.professorId };
    await (trx as Knex)('vinculos').where(onde).delete();
  }

  async excluir(entidade: Entidade, id: number, trx: unknown): Promise<void> {
    await (trx as Knex)(entidade).where({ id }).delete();
  }
}

export interface Vinculo {
  id: number;
  turmaId: number;
  disciplinaId: number;
  professorId: number;
  turma: string;
  ano: number;
  disciplina: string;
  professor: string;
}

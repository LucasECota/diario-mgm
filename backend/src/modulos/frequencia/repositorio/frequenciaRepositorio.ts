import type { Knex } from 'knex';
import type { Presenca } from '../dominio/chamada';
import type { RegistroPresenca } from '../dominio/frequencia';

export interface Aula {
  id: number;
  turmaId: number;
  disciplinaId: number;
  data: string;
  numero: number;
}

export class FrequenciaRepositorio {
  constructor(private readonly db: Knex) {}

  private consultaAulas() {
    return this.db('aulas').select('id', 'turma_id as turmaId', 'disciplina_id as disciplinaId', 'numero',
      this.db.raw("to_char(data, 'YYYY-MM-DD') as data"));
  }

  buscarAula(id: number): Promise<Aula | undefined> {
    return this.consultaAulas().where({ id }).first() as unknown as Promise<Aula | undefined>;
  }

  aulaNoHorario(turmaId: number, data: string, numero: number): Promise<Aula | undefined> {
    return this.consultaAulas().where({ turma_id: turmaId, data, numero }).first() as unknown as Promise<Aula | undefined>;
  }

  listarAulas(turmaId: number, disciplinaId: number): Promise<Aula[]> {
    return this.consultaAulas().where({ turma_id: turmaId, disciplina_id: disciplinaId })
      .orderBy([{ column: 'aulas.data', order: 'desc' }, { column: 'numero' }]) as unknown as Promise<Aula[]>;
  }

  presencasDaAula(aulaId: number, trx: unknown = this.db): Promise<Presenca[]> {
    return (trx as Knex)('presencas').where({ aula_id: aulaId }).select('aluno_id as alunoId', 'presente').orderBy('aluno_id');
  }

  async inserirAula(aula: Omit<Aula, 'id'> & { professorId: number }, trx: unknown): Promise<number> {
    const [{ id }] = await (trx as Knex)('aulas').insert({
      turma_id: aula.turmaId, disciplina_id: aula.disciplinaId, professor_id: aula.professorId,
      data: aula.data, numero: aula.numero,
    }).returning('id');
    return id;
  }

  async salvarPresencas(aulaId: number, presencas: Presenca[], trx: unknown) {
    await (trx as Knex)('presencas')
      .insert(presencas.map((p) => ({ aula_id: aulaId, aluno_id: p.alunoId, presente: p.presente })))
      .onConflict(['aula_id', 'aluno_id'])
      .merge(['presente']);
  }

  async temPresencas(alunoId: number, trx: unknown): Promise<boolean> {
    return Boolean(await (trx as Knex)('presencas').where({ aluno_id: alunoId }).first('aula_id'));
  }

  async temAulas(filtro: { turmaId: number } | { disciplinaId: number } | { professorId: number }, trx: unknown): Promise<boolean> {
    const onde = 'turmaId' in filtro ? { turma_id: filtro.turmaId }
      : 'disciplinaId' in filtro ? { disciplina_id: filtro.disciplinaId } : { professor_id: filtro.professorId };
    return Boolean(await (trx as Knex)('aulas').where(onde).first('id'));
  }

  presencasDoAluno(alunoId: number, ano: number): Promise<RegistroPresenca[]> {
    return this.db('presencas as p').join('aulas as a', 'a.id', 'p.aula_id')
      .where('p.aluno_id', alunoId)
      .whereRaw('extract(year from a.data) = ?', [ano])
      .select(this.db.raw("to_char(a.data, 'YYYY-MM-DD') as data"), 'p.presente') as unknown as Promise<RegistroPresenca[]>;
  }
}

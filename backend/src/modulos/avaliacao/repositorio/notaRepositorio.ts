import type { Knex } from 'knex';
import type { NotaBimestre } from '../dominio/regras';

export interface ChaveNota {
  alunoId: number;
  turmaId: number;
  disciplinaId: number;
  bimestre: number;
}

export interface NotaGravada extends NotaBimestre {
  id: number;
  alunoId: number;
  bimestre: number;
}

const colunas = (c: ChaveNota) => ({
  aluno_id: c.alunoId, turma_id: c.turmaId, disciplina_id: c.disciplinaId, bimestre: c.bimestre,
});

const paraNota = (l: any): NotaGravada => ({
  id: l.id, alunoId: l.aluno_id, bimestre: l.bimestre, nota: Number(l.nota),
  recuperacao: l.recuperacao === null ? null : Number(l.recuperacao),
});

export class NotaRepositorio {
  constructor(private readonly db: Knex) {}

  async buscar(chave: ChaveNota, trx: unknown): Promise<NotaGravada | undefined> {
    const l = await (trx as Knex)('notas').where(colunas(chave)).forUpdate().first();
    return l && paraNota(l);
  }

  /** Consulta simples, sem travar a linha. */
  async atual(chave: ChaveNota): Promise<NotaGravada | undefined> {
    const l = await this.db('notas').where(colunas(chave)).first();
    return l && paraNota(l);
  }

  async salvar(chave: ChaveNota, nota: NotaBimestre, trx: unknown): Promise<number> {
    const [{ id }] = await (trx as Knex)('notas')
      .insert({ ...colunas(chave), nota: nota.nota, recuperacao: nota.recuperacao })
      .onConflict(['aluno_id', 'turma_id', 'disciplina_id', 'bimestre'])
      .merge(['nota', 'recuperacao'])
      .returning('id');
    return id;
  }

  async temNotas(filtro: { alunoId: number } | { turmaId: number } | { disciplinaId: number }, trx: unknown): Promise<boolean> {
    const onde = 'alunoId' in filtro ? { aluno_id: filtro.alunoId }
      : 'turmaId' in filtro ? { turma_id: filtro.turmaId } : { disciplina_id: filtro.disciplinaId };
    return Boolean(await (trx as Knex)('notas').where(onde).first('id'));
  }

  async listar(turmaId: number, disciplinaId: number): Promise<NotaGravada[]> {
    return (await this.db('notas').where({ turma_id: turmaId, disciplina_id: disciplinaId }).orderBy('bimestre')).map(paraNota);
  }
}

import type { Knex } from 'knex';
import type { Alteracao, SituacaoLiberacao } from '../dominio/periodo';

/** Transação opaca para os serviços: só a camada de dados sabe que é do Knex. */
export type Transacao = unknown;

export interface ChaveLiberacao {
  usuarioId: number;
  turmaId: number;
  disciplinaId: number;
  bimestre: number;
}

const colunas = (c: ChaveLiberacao) => ({
  usuario_id: c.usuarioId, turma_id: c.turmaId, disciplina_id: c.disciplinaId, bimestre: c.bimestre,
});

export class HistoricoRepositorio {
  constructor(private readonly db: Knex) {}

  async inserirAuditoria(alteracoes: Alteracao[], trx: Transacao) {
    if (alteracoes.length === 0) return;
    await (trx as Knex)('auditoria').insert(
      alteracoes.map((a) => ({
        tabela: a.tabela, registro_id: a.registroId, campo: a.campo, valor_anterior: a.valorAnterior,
        valor_novo: a.valorNovo, autor: a.autor, justificativa: a.justificativa,
      })),
    );
  }

  listarAuditoria(tabela: string, registroId: string) {
    return this.db('auditoria')
      .where({ tabela, registro_id: registroId })
      .select('id', 'campo', 'valor_anterior as valorAnterior', 'valor_novo as valorNovo', 'autor',
        'justificativa', 'criado_em as criadoEm')
      .orderBy('id');
  }

  async periodoFechado(ano: number, bimestre: number): Promise<boolean> {
    return Boolean((await this.db('periodos').where({ ano, bimestre }).first())?.fechado);
  }

  listarPeriodos(ano: number): Promise<{ bimestre: number; fechado: boolean }[]> {
    return this.db('periodos').where({ ano }).select('bimestre', 'fechado');
  }

  async definirPeriodo(ano: number, bimestre: number, fechado: boolean, trx: Transacao) {
    await (trx as Knex)('periodos').insert({ ano, bimestre, fechado }).onConflict(['ano', 'bimestre']).merge(['fechado']);
  }

  async ultimaLiberacao(chave: ChaveLiberacao) {
    return this.db('liberacoes').where(colunas(chave)).orderBy('id', 'desc')
      .first('id', 'situacao', 'decidida_em as decididaEm') as Promise<
      { id: number; situacao: SituacaoLiberacao; decididaEm: Date | null } | undefined>;
  }

  async inserirLiberacao(chave: ChaveLiberacao, motivo: string): Promise<number> {
    const [{ id }] = await this.db('liberacoes').insert({ ...colunas(chave), motivo }).returning('id');
    return id;
  }

  async decidirLiberacao(id: number, situacao: SituacaoLiberacao, decididaPor: number, quando: Date): Promise<boolean> {
    return (await this.db('liberacoes').where({ id, situacao: 'pendente' })
      .update({ situacao, decidida_por: decididaPor, decidida_em: quando })) > 0;
  }

  /** Tira da lista um pedido já decidido, sem apagá-lo. */
  async removerLiberacao(id: number, trx: Transacao): Promise<boolean> {
    return (await (trx as Knex)('liberacoes').where({ id, removida: false }).whereNot({ situacao: 'pendente' })
      .update({ removida: true })) > 0;
  }

  listarLiberacoes(usuarioId?: number) {
    const consulta = this.db('liberacoes as l')
      .join('usuarios as u', 'u.id', 'l.usuario_id')
      .join('turmas as t', 't.id', 'l.turma_id')
      .join('disciplinas as d', 'd.id', 'l.disciplina_id')
      .select('l.id', 'u.nome as solicitante', 't.nome as turma', 't.ano', 'd.nome as disciplina', 'l.bimestre',
        'l.motivo', 'l.situacao', 'l.decidida_em as decididaEm')
      .where('l.removida', false)
      .orderBy('l.id', 'desc');
    if (usuarioId !== undefined) consulta.where('l.usuario_id', usuarioId);
    return consulta;
  }

  async temLiberacoes(filtro: { turmaId: number } | { disciplinaId: number }, trx: Transacao): Promise<boolean> {
    const onde = 'turmaId' in filtro ? { turma_id: filtro.turmaId } : { disciplina_id: filtro.disciplinaId };
    return Boolean(await (trx as Knex)('liberacoes').where(onde).first('id'));
  }

  /** A conta pediu ou decidiu alguma liberação, ou é autora de alguma linha da auditoria. */
  async contaTemHistorico(usuarioId: number, login: string, trx: Transacao): Promise<boolean> {
    const db = trx as Knex;
    return Boolean((await db('liberacoes').where({ usuario_id: usuarioId }).orWhere({ decidida_por: usuarioId }).first('id'))
      ?? (await db('auditoria').where({ autor: login }).first('id')));
  }

  transacao<T>(operacao: (trx: Transacao) => Promise<T>): Promise<T> {
    return this.db.transaction((trx) => operacao(trx));
  }
}

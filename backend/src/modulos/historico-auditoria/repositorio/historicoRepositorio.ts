import type { Knex } from 'knex';
import type { Alteracao, SituacaoLiberacao, ValorDaNota } from '../dominio/periodo';

/** Transação opaca para os serviços: só a camada de dados sabe que é do Knex. */
export type Transacao = unknown;

export interface ChaveLiberacao {
  usuarioId: number;
  turmaId: number;
  disciplinaId: number;
  bimestre: number;
}

/** Alteração de nota que o professor pede em um período fechado. */
export interface NovoPedido extends ChaveLiberacao, ValorDaNota {
  alunoId: number;
  motivo: string;
}

export interface Pedido extends ChaveLiberacao {
  id: number;
  /** null nos pedidos antigos, que não dizem qual nota mudar. */
  alunoId: number | null;
  nota: number | null;
  recuperacao: number | null;
  motivo: string;
  situacao: SituacaoLiberacao;
}

export interface PedidoDaLista extends Pedido {
  solicitante: string;
  turma: string;
  ano: number;
  disciplina: string;
  aluno: string | null;
  motivoRecusa: string | null;
  notaAnterior: number | null;
  recuperacaoAnterior: number | null;
  criadaEm: Date | null;
  decididaEm: Date | null;
}

export interface Decisao {
  situacao: 'aprovada' | 'recusada';
  decididaPor: number;
  quando: Date;
  motivoRecusa: string | null;
  anterior: ValorDaNota | null;
}

const numero = (v: unknown) => (v === null ? null : Number(v));
const COLUNAS_DO_PEDIDO = ['l.id', 'l.usuario_id as usuarioId', 'l.turma_id as turmaId', 'l.disciplina_id as disciplinaId',
  'l.bimestre', 'l.aluno_id as alunoId', 'l.nota', 'l.recuperacao', 'l.motivo', 'l.situacao'];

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

  /** Último pedido antigo (sem aluno): é o único tipo que libera a edição depois de aprovado. */
  async ultimaLiberacao(chave: ChaveLiberacao) {
    return this.db('liberacoes').where(colunas(chave)).whereNull('aluno_id').orderBy('id', 'desc')
      .first('id', 'situacao', 'decidida_em as decididaEm') as Promise<
      { id: number; situacao: SituacaoLiberacao; decididaEm: Date | null } | undefined>;
  }

  async temPedidoPendente({ alunoId, disciplinaId, bimestre }: NovoPedido): Promise<boolean> {
    return Boolean(await this.db('liberacoes')
      .where({ aluno_id: alunoId, disciplina_id: disciplinaId, bimestre, situacao: 'pendente' }).first('id'));
  }

  async inserirPedido(p: NovoPedido): Promise<number> {
    const [{ id }] = await this.db('liberacoes')
      .insert({ ...colunas(p), aluno_id: p.alunoId, nota: p.nota, recuperacao: p.recuperacao, motivo: p.motivo })
      .returning('id');
    return id;
  }

  /** Lê o pedido travando a linha, para duas decisões ao mesmo tempo não valerem as duas. */
  async bloquearPedido(id: number, trx: Transacao): Promise<Pedido | undefined> {
    const l = await (trx as Knex)('liberacoes as l').where('l.id', id).select(COLUNAS_DO_PEDIDO).forUpdate().first();
    return l && { ...l, nota: numero(l.nota), recuperacao: numero(l.recuperacao) };
  }

  async decidirPedido(id: number, d: Decisao, trx: Transacao) {
    await (trx as Knex)('liberacoes').where({ id }).update({
      situacao: d.situacao, decidida_por: d.decididaPor, decidida_em: d.quando, motivo_recusa: d.motivoRecusa,
      nota_anterior: d.anterior?.nota ?? null, recuperacao_anterior: d.anterior?.recuperacao ?? null,
    });
  }

  /** Só quem pediu marca o aviso como lido, e só depois de o pedido ser decidido. */
  async marcarAvisoLido(id: number, usuarioId: number): Promise<boolean> {
    return (await this.db('liberacoes').where({ id, usuario_id: usuarioId }).whereNot({ situacao: 'pendente' })
      .update({ aviso_lido: true })) > 0;
  }

  /** Tira da lista um pedido já decidido, sem apagá-lo. */
  async removerLiberacao(id: number, trx: Transacao): Promise<boolean> {
    return (await (trx as Knex)('liberacoes').where({ id, removida: false }).whereNot({ situacao: 'pendente' })
      .update({ removida: true })) > 0;
  }

  /**
   * `usuarioId` restringe aos pedidos de uma pessoa. Com `avisos`, traz os decididos que ela ainda não viu,
   * mesmo os que a coordenação já tirou da lista.
   */
  async listarLiberacoes({ usuarioId, avisos }: { usuarioId?: number; avisos?: boolean } = {}): Promise<PedidoDaLista[]> {
    const consulta = this.db('liberacoes as l')
      .join('usuarios as u', 'u.id', 'l.usuario_id')
      .join('turmas as t', 't.id', 'l.turma_id')
      .join('disciplinas as d', 'd.id', 'l.disciplina_id')
      .leftJoin('alunos as a', 'a.id', 'l.aluno_id')
      .select(...COLUNAS_DO_PEDIDO, 'u.nome as solicitante', 't.nome as turma', 't.ano', 'd.nome as disciplina',
        'a.nome as aluno', 'l.motivo_recusa as motivoRecusa', 'l.nota_anterior as notaAnterior',
        'l.recuperacao_anterior as recuperacaoAnterior', 'l.criada_em as criadaEm', 'l.decidida_em as decididaEm')
      .orderBy('l.id', 'desc');
    if (usuarioId !== undefined) consulta.where('l.usuario_id', usuarioId);
    if (avisos) consulta.where('l.aviso_lido', false).whereNot('l.situacao', 'pendente');
    else consulta.where('l.removida', false);
    return (await consulta).map((l: any) => ({
      ...l, nota: numero(l.nota), recuperacao: numero(l.recuperacao),
      notaAnterior: numero(l.notaAnterior), recuperacaoAnterior: numero(l.recuperacaoAnterior),
    }));
  }

  async temLiberacoes(filtro: { alunoId: number } | { turmaId: number } | { disciplinaId: number }, trx: Transacao): Promise<boolean> {
    const onde = 'alunoId' in filtro ? { aluno_id: filtro.alunoId }
      : 'turmaId' in filtro ? { turma_id: filtro.turmaId } : { disciplina_id: filtro.disciplinaId };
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

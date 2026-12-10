import type { Knex } from 'knex';

// O pedido de liberação passa a levar a alteração proposta: aceito, a nota muda na hora.
// Pedidos antigos ficam com aluno_id nulo e continuam só liberando a edição por 48 horas.
// As colunas são novas em uma tabela em que diario_app já tem SELECT, INSERT e UPDATE.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('liberacoes', (t) => {
    t.integer('aluno_id').references('id').inTable('alunos');
    t.decimal('nota', 4, 2).checkBetween([0, 25]);
    t.decimal('recuperacao', 4, 2).checkBetween([0, 25]);
    // Nota que valia quando o pedido foi decidido, para o resumo continuar mostrando o antes e o depois.
    t.decimal('nota_anterior', 4, 2);
    t.decimal('recuperacao_anterior', 4, 2);
    t.string('motivo_recusa', 500);
    t.boolean('aviso_lido').notNullable().defaultTo(false);
    t.timestamp('criada_em', { useTz: true }); // sem data nos pedidos antigos
  });
  await knex.raw('ALTER TABLE liberacoes ALTER COLUMN criada_em SET DEFAULT now()');
  // O que já foi decidido antes não vira aviso novo para o professor.
  await knex('liberacoes').whereNot({ situacao: 'pendente' }).update({ aviso_lido: true });
  await knex.raw(`CREATE UNIQUE INDEX liberacoes_pedido_pendente
    ON liberacoes (aluno_id, disciplina_id, bimestre) WHERE situacao = 'pendente'`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX liberacoes_pedido_pendente');
  await knex.schema.alterTable('liberacoes', (t) => t.dropColumns('aluno_id', 'nota', 'recuperacao', 'nota_anterior',
    'recuperacao_anterior', 'motivo_recusa', 'aviso_lido', 'criada_em'));
}

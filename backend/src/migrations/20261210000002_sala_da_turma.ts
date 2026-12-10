import type { Knex } from 'knex';

// Sala em que a turma tem aula. Uma sala só recebe uma turma ativa por ano letivo e turno;
// turmas inativas não ocupam sala.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('turmas', (t) => {
    t.integer('sala_id').references('id').inTable('salas');
  });
  await knex.raw('CREATE UNIQUE INDEX turmas_sala_ocupada ON turmas (sala_id, ano, turno) WHERE ativo');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('turmas', (t) => t.dropColumn('sala_id')); // leva o índice junto
}

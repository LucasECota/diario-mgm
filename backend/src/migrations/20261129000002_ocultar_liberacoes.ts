import type { Knex } from 'knex';

// Pedidos já decididos podem sair da lista. Nada é apagado (RN06): só deixam de ser exibidos.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('liberacoes', (t) => t.boolean('removida').notNullable().defaultTo(false));
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('liberacoes', (t) => t.dropColumn('removida'));
}

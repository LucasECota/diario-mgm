import type { Knex } from 'knex';

// Disciplina que o professor leciona, escolhida no cadastro. As turmas continuam nos vínculos.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('professores', (t) => {
    t.integer('disciplina_id').references('id').inTable('disciplinas');
  });
  // Quem já tinha turmas recebe a disciplina do primeiro vínculo ativo.
  await knex.raw(`
    UPDATE professores p SET disciplina_id = (
      SELECT v.disciplina_id FROM vinculos v WHERE v.professor_id = p.id AND v.ativo ORDER BY v.id LIMIT 1
    )
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('professores', (t) => t.dropColumn('disciplina_id'));
}

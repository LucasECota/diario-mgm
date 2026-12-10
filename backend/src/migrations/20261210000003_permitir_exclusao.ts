import type { Knex } from 'knex';

// Exclusão de cadastros feitos por engano. A API só apaga o que não tem histórico, e o banco
// continua negando DELETE em notas, presenças, aulas, liberações, períodos e auditoria.
const USUARIO_APP = 'diario_app';
const TABELAS = 'alunos, matriculas, professores, usuarios, vinculos, turmas, disciplinas, salas';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`GRANT DELETE ON ${TABELAS} TO ${USUARIO_APP}`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`REVOKE DELETE ON ${TABELAS} FROM ${USUARIO_APP}`);
}

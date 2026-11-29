import type { Knex } from 'knex';

// Incremento 1: acesso, cadastros (H01), chamada (H02) e notas (H04).
// A aplicação nunca recebe DELETE: cadastros são inativados (RN06, RN07).

const USUARIO_APP = 'diario_app';
// Em ordem de criação (o down remove na ordem inversa).
const TABELAS = ['usuarios', 'professores', 'turmas', 'disciplinas', 'salas', 'vinculos', 'matriculas',
  'periodos', 'liberacoes', 'aulas', 'presencas', 'notas'];

export async function up(knex: Knex): Promise<void> {
  const ativo = (t: Knex.CreateTableBuilder) => t.boolean('ativo').notNullable().defaultTo(true);
  const ref = (t: Knex.CreateTableBuilder, coluna: string, tabela: string) =>
    t.integer(coluna).notNullable().references('id').inTable(tabela);

  await knex.schema.createTable('usuarios', (t) => {
    t.increments('id');
    t.string('login', 60).notNullable().unique();
    t.string('nome', 200).notNullable();
    t.string('senha_hash', 200).notNullable();
    t.string('papel', 20).notNullable().checkIn(['gestao', 'professor']);
    ativo(t);
  });
  await knex.schema.alterTable('alunos', (t) => {
    t.date('data_nascimento');
    t.string('responsavel', 200);
    ativo(t);
  });
  await knex.schema.createTable('professores', (t) => {
    t.increments('id');
    t.string('nome', 200).notNullable();
    t.integer('usuario_id').unique().references('id').inTable('usuarios');
    ativo(t);
  });
  await knex.schema.createTable('turmas', (t) => {
    t.increments('id');
    t.string('nome', 60).notNullable();
    t.integer('ano').notNullable();
    t.string('turno', 10).notNullable();
    ativo(t);
    t.unique(['nome', 'ano']);
  });
  await knex.schema.createTable('disciplinas', (t) => {
    t.increments('id');
    t.string('nome', 100).notNullable().unique();
    ativo(t);
  });
  await knex.schema.createTable('salas', (t) => {
    t.increments('id');
    t.string('nome', 60).notNullable().unique();
    t.integer('capacidade').notNullable();
    ativo(t);
  });
  await knex.schema.createTable('vinculos', (t) => {
    t.increments('id');
    ref(t, 'turma_id', 'turmas');
    ref(t, 'disciplina_id', 'disciplinas');
    ref(t, 'professor_id', 'professores');
    ativo(t);
  });
  await knex.raw('CREATE UNIQUE INDEX vinculos_ativo_unico ON vinculos (turma_id, disciplina_id) WHERE ativo');
  await knex.schema.createTable('matriculas', (t) => {
    t.increments('id');
    ref(t, 'aluno_id', 'alunos');
    ref(t, 'turma_id', 'turmas');
    t.integer('ano').notNullable();
    t.unique(['aluno_id', 'ano']); // RN07
  });
  await knex.schema.createTable('periodos', (t) => {
    t.integer('ano').notNullable();
    t.integer('bimestre').notNullable();
    t.boolean('fechado').notNullable();
    t.primary(['ano', 'bimestre']);
  });
  await knex.schema.createTable('liberacoes', (t) => {
    t.increments('id');
    ref(t, 'usuario_id', 'usuarios');
    ref(t, 'turma_id', 'turmas');
    ref(t, 'disciplina_id', 'disciplinas');
    t.integer('bimestre').notNullable();
    t.string('motivo', 500).notNullable();
    t.string('situacao', 10).notNullable().defaultTo('pendente');
    t.integer('decidida_por').references('id').inTable('usuarios');
    t.timestamp('decidida_em', { useTz: true });
  });
  await knex.schema.createTable('aulas', (t) => {
    t.increments('id');
    ref(t, 'turma_id', 'turmas');
    ref(t, 'disciplina_id', 'disciplinas');
    ref(t, 'professor_id', 'professores');
    t.date('data').notNullable();
    t.integer('numero').notNullable();
    t.unique(['turma_id', 'data', 'numero']);
  });
  await knex.schema.createTable('presencas', (t) => {
    ref(t, 'aula_id', 'aulas');
    ref(t, 'aluno_id', 'alunos');
    t.boolean('presente').notNullable();
    t.primary(['aula_id', 'aluno_id']);
    t.index(['aluno_id']);
  });
  await knex.schema.createTable('notas', (t) => {
    t.increments('id');
    ref(t, 'aluno_id', 'alunos');
    ref(t, 'turma_id', 'turmas');
    ref(t, 'disciplina_id', 'disciplinas');
    t.integer('bimestre').notNullable().checkBetween([1, 4]);
    t.decimal('nota', 4, 2).notNullable().checkBetween([0, 25]);
    t.decimal('recuperacao', 4, 2).checkBetween([0, 25]);
    t.unique(['aluno_id', 'turma_id', 'disciplina_id', 'bimestre']);
  });

  await knex.raw(`GRANT UPDATE ON alunos TO ${USUARIO_APP}`);
  await knex.raw(`GRANT SELECT, INSERT, UPDATE ON ${TABELAS.join(', ')} TO ${USUARIO_APP}`);
  await knex.raw(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${USUARIO_APP}`);
}

export async function down(knex: Knex): Promise<void> {
  for (const tabela of [...TABELAS].reverse()) await knex.schema.dropTableIfExists(tabela);
  await knex.schema.alterTable('alunos', (t) => t.dropColumns('data_nascimento', 'responsavel', 'ativo'));
  await knex.raw(`REVOKE UPDATE ON alunos FROM ${USUARIO_APP}`);
}

// Monta dados fictícios pela própria API. Cada arquivo começa e termina com o banco de teste vazio.
import request from 'supertest';
import type { Knex } from 'knex';
import { criarAcesso, criarApp } from '../../src/app';
import { conexaoApp, prepararBanco } from './ambiente';

export const SENHA = 'senha-ficticia';
export const ANO = 2025; // ano já encerrado: qualquer data dele serve para chamada

const TABELAS = 'presencas, aulas, notas, liberacoes, periodos, matriculas, vinculos, professores, turmas, '
  + 'disciplinas, salas, alunos, usuarios, auditoria';

async function limparBanco(dono: Knex) {
  const { rows } = await dono.raw('select current_database() as nome');
  if (!String(rows[0].nome).includes('teste')) throw new Error('Os testes só podem apagar um banco de teste.');
  await dono.raw(`TRUNCATE ${TABELAS} RESTART IDENTITY CASCADE`);
}

export async function criarCenario() {
  const dono = await prepararBanco();
  await limparBanco(dono);
  const app = conexaoApp();
  const acesso = criarAcesso(app);
  const servidor = criarApp(app, acesso);
  await acesso.garantirGestao('coord.ficticia', SENHA);

  const como = async (login: string, senha = SENHA) => {
    const r = await request(servidor).post('/acesso/login').send({ login, senha });
    expect(r.status).toBe(200);
    return request.agent(servidor).set('Authorization', `Bearer ${r.body.token}`);
  };
  const gestao = await como('coord.ficticia');

  const criar = async (caminho: string, corpo: object): Promise<number> => {
    const r = await gestao.post(caminho).send(corpo);
    expect(r.body.erro).toBeUndefined();
    expect(r.status).toBe(201);
    return r.body.id;
  };

  /** Turma com uma disciplina, o professor dela (já logado) e os alunos matriculados. */
  const turmaCompleta = async (marca: string, quantosAlunos = 2) => {
    const turmaId = await criar('/turmas', { nome: `Turma ${marca}`, ano: ANO, turno: 'manha' });
    const disciplinaId = await criar('/disciplinas', { nome: `Disciplina ${marca}` });
    const professorId = await criar('/professores', { nome: `Professor ${marca}`, login: `prof.${marca}`, senha: SENHA });
    const vinculoId = await criar('/vinculos', { turmaId, disciplinaId, professorId });
    const alunos: number[] = [];
    for (let i = 1; i <= quantosAlunos; i++) alunos.push(await criar('/alunos', { nome: `Aluno ${marca} ${i}`, turmaId }));
    return { turmaId, disciplinaId, professorId, vinculoId, alunos, professor: await como(`prof.${marca}`) };
  };

  const fechar = async () => {
    await limparBanco(dono);
    await app.destroy();
    await dono.destroy();
  };

  return { dono, app, acesso, servidor, gestao, como, criar, turmaCompleta, fechar };
}

export type Cenario = Awaited<ReturnType<typeof criarCenario>>;
export type Turma = Awaited<ReturnType<Cenario['turmaCompleta']>>;

/** Lança as notas dos bimestres, na ordem, como gestão. */
export async function lancarNotas(c: Cenario, t: { turmaId: number; disciplinaId: number }, alunoId: number, notas: number[]) {
  for (const [i, nota] of notas.entries()) {
    const r = await c.gestao.put('/notas').send({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, alunoId, bimestre: i + 1, nota });
    expect(r.status).toBe(204);
  }
}

/** Faz uma chamada por dia; `presencas[aluno]` diz em quais dias ele veio. */
export async function fazerChamadas(t: Turma, presencas: boolean[][]) {
  for (let dia = 0; dia < presencas[0].length; dia++) {
    const r = await t.professor.post('/chamadas').send({
      turmaId: t.turmaId, disciplinaId: t.disciplinaId, data: `${ANO}-03-${String(dia + 1).padStart(2, '0')}`, aula: 1,
      presencas: t.alunos.map((alunoId, i) => ({ alunoId, presente: presencas[i][dia] })),
    });
    expect(r.status).toBe(201);
  }
}

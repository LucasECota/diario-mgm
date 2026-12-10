import request from 'supertest';
import type { Knex } from 'knex';
import { criarAcesso, criarApp } from '../../src/app';
import { conexaoApp, prepararBanco } from './ambiente';

describe('limite de turmas por professor', () => {
  let dono: Knex;
  let app: Knex;
  let api: ReturnType<typeof request.agent>;
  const marca = `lim${Date.now()}`;

  const criar = async (caminho: string, corpo: object) => {
    const r = await api.post(caminho).send(corpo);
    expect(r.status).toBe(201);
    return r.body.id as number;
  };

  beforeAll(async () => {
    dono = await prepararBanco();
    app = conexaoApp();
    const acesso = criarAcesso(app);
    await acesso.garantirGestao(`${marca}.gestao`, 'senha-ficticia-teste');
    const { token } = await acesso.entrar({ login: `${marca}.gestao`, senha: 'senha-ficticia-teste' });
    api = request.agent(criarApp(app, acesso)).set('Authorization', `Bearer ${token}`);
  });

  afterAll(async () => {
    await dono('vinculos').del();
    await app.destroy();
    await dono.destroy();
  });

  it('só aceita turma de manhã ou à tarde', async () => {
    const r = await api.post('/turmas').send({ nome: `${marca} noturna`, ano: 2026, turno: 'noite' });
    expect(r.status).toBe(400);
  });

  it('recusa a 7ª turma do ano, mas aceita outra disciplina, outro ano e a troca de turma', async () => {
    const professorId = await criar('/professores', { nome: 'Professor Lotado', login: `${marca}.prof`, senha: 'senha-ficticia' });
    const disciplinaId = await criar('/disciplinas', { nome: `${marca} primeira` });
    const outraDisciplinaId = await criar('/disciplinas', { nome: `${marca} segunda` });
    const turmas: number[] = [];
    for (let i = 1; i <= 7; i++) turmas.push(await criar('/turmas', { nome: `${marca} ${i}`, ano: 2026, turno: 'manha' }));
    const vinculos: number[] = [];
    for (const turmaId of turmas.slice(0, 6)) vinculos.push(await criar('/vinculos', { turmaId, disciplinaId, professorId }));

    const setima = await api.post('/vinculos').send({ turmaId: turmas[6], disciplinaId, professorId });
    expect(setima.status).toBe(409);
    expect(setima.body.erro).toMatch(/máximo por professor/);

    await criar('/vinculos', { turmaId: turmas[0], disciplinaId: outraDisciplinaId, professorId });
    const anoPassado = await criar('/turmas', { nome: `${marca} antiga`, ano: 2025, turno: 'manha' });
    await criar('/vinculos', { turmaId: anoPassado, disciplinaId, professorId });

    expect((await api.patch(`/vinculos/${vinculos[5]}/inativar`)).status).toBe(204);
    await criar('/vinculos', { turmaId: turmas[6], disciplinaId, professorId });
  });
});

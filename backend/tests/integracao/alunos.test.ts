import request from 'supertest';
import type { Knex } from 'knex';
import { criarAcesso, criarApp } from '../../src/app';
import { conexaoApp, prepararBanco } from './ambiente';

describe('API /alunos (integração: rota, serviço, repositório e PostgreSQL)', () => {
  let dono: Knex;
  let app: Knex;
  let token: string;
  let turmaId: number;

  // A API de alunos é restrita à gestão: o teste entra antes com uma conta fictícia.
  const apiDaGestao = () => {
    const agente = request.agent(criarApp(app, acesso));
    return agente.set('Authorization', `Bearer ${token}`);
  };
  let acesso: ReturnType<typeof criarAcesso>;

  beforeAll(async () => {
    dono = await prepararBanco();
    app = conexaoApp();
    acesso = criarAcesso(app);
    await acesso.garantirGestao('gestao.teste', 'senha-ficticia-teste');
    ({ token } = await acesso.entrar({ login: 'gestao.teste', senha: 'senha-ficticia-teste' }));
    [{ id: turmaId }] = await dono('turmas').insert({ nome: `alunos${Date.now()}`, ano: 2026, turno: 'manha' }).returning('id');
  });

  const apagarAlunos = async () => {
    await dono('matriculas').del();
    await dono('alunos').del();
  };

  beforeEach(apagarAlunos);

  afterAll(async () => {
    await apagarAlunos();
    await dono('turmas').where({ id: turmaId }).del();
    await app.destroy();
    await dono.destroy();
  });

  it('cadastra um aluno fictício e o lista', async () => {
    const api = apiDaGestao();

    const criado = await api.post('/alunos').send({ nome: 'Aluno Ficticio Teste', turmaId });
    expect(criado.status).toBe(201);
    expect(criado.body).toMatchObject({ nome: 'Aluno Ficticio Teste' });
    expect(typeof criado.body.id).toBe('number');

    const lista = await api.get('/alunos');
    expect(lista.status).toBe(200);
    expect(lista.body).toHaveLength(1);
    expect(lista.body[0]).toMatchObject({ id: criado.body.id, nome: 'Aluno Ficticio Teste' });
  });

  it('responde 400 para nome vazio e não grava nada', async () => {
    const api = apiDaGestao();

    const resposta = await api.post('/alunos').send({ nome: '  ' });
    expect(resposta.status).toBe(400);
    expect(resposta.body.erro).toMatch(/obrigatório/);

    expect((await api.get('/alunos')).body).toEqual([]);
  });

  it.each([undefined, null, ''])('responde 400 para aluno sem turma (%p) e não grava nada', async (semTurma) => {
    const api = apiDaGestao();

    const resposta = await api.post('/alunos').send({ nome: 'Aluno Sem Turma', turmaId: semTurma });
    expect(resposta.status).toBe(400);
    expect(resposta.body.erro).toMatch(/Escolha a turma/);

    expect((await api.get('/alunos')).body).toEqual([]);
  });

  it('responde 400 para JSON malformado', async () => {
    const resposta = await apiDaGestao().post('/alunos').set('Content-Type', 'application/json').send('{ruim');
    expect(resposta.status).toBe(400);
  });

  it('responde ok em /saude', async () => {
    const resposta = await request(criarApp(app)).get('/saude');
    expect(resposta.body).toEqual({ status: 'ok' });
  });
});

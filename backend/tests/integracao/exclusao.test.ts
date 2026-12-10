import request from 'supertest';
import type { Knex } from 'knex';
import { criarAcesso, criarApp } from '../../src/app';
import { conexaoApp, prepararBanco } from './ambiente';

describe('exclusão de cadastro feito por engano (só sem histórico)', () => {
  let dono: Knex;
  let app: Knex;
  let api: ReturnType<typeof request.agent>;
  let euId: number;
  const marca = `exc${Date.now()}`;

  const criar = async (caminho: string, corpo: object) => {
    const r = await api.post(caminho).send(corpo);
    expect(r.status).toBe(201);
    return r.body.id as number;
  };
  const existe = async (tabela: string, onde: object) => Boolean(await dono(tabela).where(onde).first());

  beforeAll(async () => {
    dono = await prepararBanco();
    app = conexaoApp();
    const acesso = criarAcesso(app);
    await acesso.garantirGestao(`${marca}.gestao`, 'senha-ficticia-teste');
    const { token, usuario } = await acesso.entrar({ login: `${marca}.gestao`, senha: 'senha-ficticia-teste' });
    euId = usuario.id;
    api = request.agent(criarApp(app, acesso)).set('Authorization', `Bearer ${token}`);
  });

  // Os outros testes apagam a tabela de alunos: não pode sobrar nada que aponte para ela.
  afterAll(async () => {
    for (const tabela of ['notas', 'matriculas', 'vinculos']) await dono(tabela).del();
    await app.destroy();
    await dono.destroy();
  });

  it('exclui um aluno recém-cadastrado, com a matrícula, e registra na auditoria', async () => {
    const turma = await criar('/turmas', { nome: `${marca} A`, ano: 2026, turno: 'manha' });
    const aluno = await criar('/alunos', { nome: 'Aluno Por Engano', turmaId: turma });

    expect((await api.delete(`/alunos/${aluno}`)).status).toBe(204);
    expect(await existe('alunos', { id: aluno })).toBe(false);
    expect(await existe('matriculas', { aluno_id: aluno })).toBe(false);
    expect(await existe('auditoria', { tabela: 'alunos', registro_id: String(aluno), campo: 'excluido', autor: `${marca}.gestao` })).toBe(true);
  });

  it('recusa com 409 quando há histórico e não apaga nada', async () => {
    const turma = await criar('/turmas', { nome: `${marca} B`, ano: 2026, turno: 'manha' });
    const disciplina = await criar('/disciplinas', { nome: `${marca} disciplina` });
    const aluno = await criar('/alunos', { nome: 'Aluno Com Nota', turmaId: turma });
    await dono('notas').insert({ aluno_id: aluno, turma_id: turma, disciplina_id: disciplina, bimestre: 1, nota: 20 });

    for (const caminho of [`/alunos/${aluno}`, `/turmas/${turma}`, `/disciplinas/${disciplina}`]) {
      const r = await api.delete(caminho);
      expect(r.status).toBe(409);
      expect(r.body.erro).toMatch(/Use Inativar/);
    }
    expect(await existe('matriculas', { aluno_id: aluno })).toBe(true);
  });

  it('exclui o professor sem chamadas junto com os vínculos e a conta de acesso', async () => {
    const turma = await criar('/turmas', { nome: `${marca} C`, ano: 2026, turno: 'tarde' });
    const disciplina = await criar('/disciplinas', { nome: `${marca} outra` });
    const professor = await criar('/professores', { nome: 'Professor Por Engano', login: `${marca}.prof`, senha: 'senha-ficticia' });
    await criar('/vinculos', { turmaId: turma, disciplinaId: disciplina, professorId: professor });

    expect((await api.delete(`/professores/${professor}`)).status).toBe(204);
    expect(await existe('vinculos', { professor_id: professor })).toBe(false);
    expect(await existe('usuarios', { login: `${marca}.prof` })).toBe(false);
    expect((await api.delete(`/turmas/${turma}`)).status).toBe(204);
    expect((await api.delete(`/disciplinas/${disciplina}`)).status).toBe(204);
  });

  it('não exclui a própria conta, mas exclui outra conta sem histórico', async () => {
    expect((await api.delete(`/acesso/usuarios/${euId}`)).status).toBe(409);
    const outra = await criar('/acesso/usuarios', { nome: 'Conta Errada', login: `${marca}.errada`, senha: 'senha-ficticia', papel: 'gestao' });
    expect((await api.delete(`/acesso/usuarios/${outra}`)).status).toBe(204);
    expect((await api.delete(`/acesso/usuarios/${outra}`)).status).toBe(404);
  });

  it('só a coordenação exclui', async () => {
    await criar('/acesso/usuarios', { nome: 'Professor Comum', login: `${marca}.comum`, senha: 'senha-ficticia', papel: 'professor' });
    const anonimo = request(criarApp(app));
    expect((await anonimo.delete('/salas/1')).status).toBe(401);
    const acesso = criarAcesso(app);
    const { token } = await acesso.entrar({ login: `${marca}.comum`, senha: 'senha-ficticia' });
    const r = await request(criarApp(app, acesso)).delete('/salas/1').set('Authorization', `Bearer ${token}`);
    expect(r.status).toBe(403);
  });
});

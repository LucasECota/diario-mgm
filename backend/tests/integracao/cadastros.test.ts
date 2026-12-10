import { ANO, criarCenario, type Cenario } from './cenario';

describe('cadastro de alunos, matrículas, turnos e salas', () => {
  let c: Cenario;
  let n = 0;

  beforeAll(async () => { c = await criarCenario(); });
  afterAll(() => c.fechar());
  beforeEach(() => { n++; });

  const turma = (extra: object = {}) => ({ nome: `T${n}-${Math.random().toString(36).slice(2, 8)}`, ano: ANO, turno: 'manha', ...extra });
  const alunoPeloNome = async (nome: string) =>
    (await c.gestao.get('/alunos')).body.find((a: { nome: string }) => a.nome === nome);

  describe('aluno já nasce matriculado', () => {
    it('com a turma informada, a matrícula é criada no ano da turma', async () => {
      const turmaId = await c.criar('/turmas', turma());
      const id = await c.criar('/alunos', { nome: `Matriculado ${n}`, dataNascimento: '2014-03-09', responsavel: 'Responsavel', turmaId });
      expect(await c.dono('matriculas').where({ aluno_id: id })).toEqual([expect.objectContaining({ turma_id: turmaId, ano: ANO })]);
      expect(await alunoPeloNome(`Matriculado ${n}`)).toMatchObject({ turmaId, turmaAno: ANO, dataNascimento: '2014-03-09' });
    });

    it('turma inexistente ou inativa não deixa um aluno solto no cadastro', async () => {
      const inativa = await c.criar('/turmas', turma());
      await c.gestao.patch(`/turmas/${inativa}`).send({ ativo: false });
      expect((await c.gestao.post('/alunos').send({ nome: `Solto ${n}`, turmaId: inativa })).status).toBe(409);
      expect((await c.gestao.post('/alunos').send({ nome: `Solto ${n}`, turmaId: 999999 })).status).toBe(404);
      expect(await alunoPeloNome(`Solto ${n}`)).toBeUndefined();
    });

    it('só uma matrícula por ano letivo, mas uma nova a cada ano (RN07)', async () => {
      const [a, b] = [await c.criar('/turmas', turma()), await c.criar('/turmas', turma())];
      const proximoAno = await c.criar('/turmas', turma({ ano: ANO + 1 }));
      const alunoId = await c.criar('/alunos', { nome: `Repetido ${n}`, turmaId: a });
      expect((await c.gestao.post('/matriculas').send({ alunoId, turmaId: b })).status).toBe(409);
      expect((await c.gestao.post('/matriculas').send({ alunoId, turmaId: proximoAno })).status).toBe(201);
    });
  });

  describe('sala: uma turma ativa por ano e turno', () => {
    let salaId: number;
    beforeEach(async () => { salaId = await c.criar('/salas', { nome: `Sala ${n}`, capacidade: 30 }); });

    it('recusa a segunda turma no mesmo ano e turno', async () => {
      await c.criar('/turmas', turma({ salaId }));
      const r = await c.gestao.post('/turmas').send(turma({ salaId }));
      expect(r.status).toBe(409);
      expect(r.body.erro).toMatch(/já está ocupada/);
    });

    it('aceita a mesma sala em outro turno ou outro ano', async () => {
      await c.criar('/turmas', turma({ salaId }));
      await c.criar('/turmas', turma({ salaId, turno: 'tarde' }));
      await c.criar('/turmas', turma({ salaId, ano: ANO + 1 }));
    });

    it('turma inativa libera a sala e não volta se ela foi ocupada', async () => {
      const antiga = await c.criar('/turmas', turma({ salaId }));
      await c.gestao.patch(`/turmas/${antiga}`).send({ ativo: false });
      await c.criar('/turmas', turma({ salaId }));
      expect((await c.gestao.patch(`/turmas/${antiga}`).send({ ativo: true })).status).toBe(409);
    });

    it('editar uma turma para uma sala ocupada é recusado; manter a própria sala é aceito', async () => {
      const dados = turma({ salaId });
      const dona = await c.criar('/turmas', dados);
      const semSala = turma();
      const outra = await c.criar('/turmas', semSala);
      expect((await c.gestao.put(`/turmas/${outra}`).send({ ...semSala, salaId })).status).toBe(409);
      expect((await c.gestao.put(`/turmas/${dona}`).send(dados)).status).toBe(200);
    });

    it('sala inativa ou inexistente não recebe turma', async () => {
      await c.gestao.patch(`/salas/${salaId}`).send({ ativo: false });
      expect((await c.gestao.post('/turmas').send(turma({ salaId }))).status).toBe(409);
      expect((await c.gestao.post('/turmas').send(turma({ salaId: 999999 }))).status).toBe(400);
    });
  });

  it('turma só existe de manhã ou à tarde', async () => {
    expect((await c.gestao.post('/turmas').send(turma({ turno: 'noite' }))).status).toBe(400);
    expect((await c.gestao.post('/turmas').send(turma({ turno: 'tarde' }))).status).toBe(201);
  });

  it('cada disciplina da turma tem um professor só', async () => {
    const t = await c.turmaCompleta(`vinc${n}`, 0);
    const outro = await c.criar('/professores', { nome: 'Outro', login: `outro${n}`, senha: 'senha-ficticia' });
    const corpo = { turmaId: t.turmaId, disciplinaId: t.disciplinaId, professorId: outro };
    expect((await c.gestao.post('/vinculos').send(corpo)).status).toBe(409);
    expect((await c.gestao.patch(`/vinculos/${t.vinculoId}/inativar`)).status).toBe(204);
    expect((await c.gestao.post('/vinculos').send(corpo)).status).toBe(201);
  });

  it('professor novo precisa de login e senha', async () => {
    expect((await c.gestao.post('/professores').send({ nome: 'Sem Acesso' })).status).toBe(400);
  });

  it('cadastro que não existe responde 404', async () => {
    expect((await c.gestao.get('/inexistente')).status).toBe(404);
    expect((await c.gestao.put('/salas/999999').send({ nome: 'x', capacidade: 1 })).status).toBe(404);
  });
});

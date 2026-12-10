import { ANO, criarCenario, type Cenario, type Turma } from './cenario';

describe('chamada e frequência', () => {
  let c: Cenario;
  let t: Turma;

  beforeAll(async () => { c = await criarCenario(); });
  afterAll(() => c.fechar());
  let n = 0;
  beforeEach(async () => { t = await c.turmaCompleta(`ch${++n}`); });

  const corpo = (mudancas: object = {}, presentes = [true, false]) => ({
    turmaId: t.turmaId, disciplinaId: t.disciplinaId, data: `${ANO}-03-10`, aula: 1,
    presencas: t.alunos.map((alunoId, i) => ({ alunoId, presente: presentes[i] })),
    ...mudancas,
  });
  const quadro = async () =>
    (await c.gestao.get(`/notas?turmaId=${t.turmaId}&disciplinaId=${t.disciplinaId}`)).body as { frequencia: Record<string, unknown> }[];

  it('o professor registra a chamada, que fica na lista e na auditoria', async () => {
    const r = await t.professor.post('/chamadas').send(corpo());
    expect(r.status).toBe(201);

    const lista = await t.professor.get(`/chamadas?turmaId=${t.turmaId}&disciplinaId=${t.disciplinaId}`);
    expect(lista.body).toEqual([expect.objectContaining({ id: r.body.id, data: `${ANO}-03-10`, numero: 1 })]);
    const detalhe = await t.professor.get(`/chamadas/${r.body.id}`);
    expect(detalhe.body.presencas.map((p: { presente: boolean }) => p.presente)).toEqual([true, false]);
    const auditoria = await c.gestao.get(`/historico/auditoria?tabela=presencas&registro=${r.body.id}-${t.alunos[1]}`);
    expect(auditoria.body).toEqual([expect.objectContaining({ valorAnterior: null, valorNovo: 'falta', autor: `prof.ch${n}` })]);
  });

  it('a coordenação não faz a chamada no lugar do professor', async () => {
    expect((await c.gestao.post('/chamadas').send(corpo())).status).toBe(403);
  });

  it('só há uma chamada por turma e disciplina no dia', async () => {
    expect((await t.professor.post('/chamadas').send(corpo())).status).toBe(201);
    expect((await t.professor.post('/chamadas').send(corpo())).status).toBe(409);
    expect((await t.professor.post('/chamadas').send(corpo({ aula: 2 }))).status).toBe(409);
    expect((await t.professor.post('/chamadas').send(corpo({ aula: undefined, data: `${ANO}-03-11` }))).status).toBe(201);
  });

  it.each([1, 10])('aceita a aula %p', async (aula) => {
    expect((await t.professor.post('/chamadas').send(corpo({ aula }))).status).toBe(201);
  });

  it.each([
    ['aula 0', { aula: 0 }],
    ['aula 11', { aula: 11 }],
    ['data futura', { data: '2999-01-01' }],
    ['data de outro ano letivo', { data: `${ANO - 1}-03-10` }],
    ['data que não existe', { data: `${ANO}-02-30` }],
    ['sem presenças', { presencas: undefined }],
    ['lista incompleta', { presencas: [] }],
  ])('recusa %s sem gravar nada', async (_caso, mudancas) => {
    expect((await t.professor.post('/chamadas').send(corpo(mudancas))).status).toBe(400);
    expect(await c.dono('aulas').where({ turma_id: t.turmaId })).toEqual([]);
  });

  it('presença em qualquer aula do dia conta o dia todo', async () => {
    // outra disciplina do mesmo professor na mesma turma
    const { professor_id: professorId } = await c.dono('vinculos').where({ turma_id: t.turmaId }).first();
    const { body: outra } = await c.gestao.post('/disciplinas').send({ nome: `Outra ch${n}` });
    await c.gestao.post('/vinculos').send({ turmaId: t.turmaId, disciplinaId: outra.id, professorId });

    await t.professor.post('/chamadas').send(corpo({ aula: undefined }, [false, false]));
    expect((await t.professor.post('/chamadas').send(corpo({ aula: undefined, disciplinaId: outra.id }, [true, false]))).status).toBe(201);
    const [primeiro, segundo] = await quadro();
    expect(primeiro.frequencia).toMatchObject({ diasRegistrados: 1, faltas: 0, percentual: 100 });
    expect(segundo.frequencia).toMatchObject({ diasRegistrados: 1, faltas: 1, percentual: 0 });
  });

  it('só a coordenação corrige, com justificativa, e a correção fica registrada', async () => {
    const { body: { id } } = await t.professor.post('/chamadas').send(corpo());
    const presencas = t.alunos.map((alunoId) => ({ alunoId, presente: true }));
    const justificativa = 'Aluno estava presente';

    expect((await t.professor.put(`/chamadas/${id}`).send({ presencas, justificativa })).status).toBe(403);
    expect((await c.gestao.put(`/chamadas/${id}`).send({ presencas })).status).toBe(400);
    expect((await c.gestao.put(`/chamadas/${id}`).send({ presencas, justificativa })).status).toBe(204);
    // repetir não muda nada
    expect((await c.gestao.put(`/chamadas/${id}`).send({ presencas, justificativa })).status).toBe(400);

    const auditoria = await c.gestao.get(`/historico/auditoria?tabela=presencas&registro=${id}-${t.alunos[1]}`);
    expect(auditoria.body).toHaveLength(2);
    expect(auditoria.body[1]).toMatchObject({
      valorAnterior: 'falta', valorNovo: 'presente', autor: 'coord.ficticia', justificativa,
    });
  });

  it('chamada inexistente responde 404', async () => {
    expect((await c.gestao.get('/chamadas/999999')).status).toBe(404);
    expect((await c.gestao.put('/chamadas/999999').send({ presencas: [], justificativa: 'x' })).status).toBe(404);
  });
});

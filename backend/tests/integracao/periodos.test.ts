import { ANO, criarCenario, type Cenario, type Turma } from './cenario';

describe('período fechado e liberação (RN06)', () => {
  let c: Cenario;
  let t: Turma;
  let n = 0;

  beforeAll(async () => { c = await criarCenario(); });
  afterAll(() => c.fechar());
  beforeEach(async () => {
    t = await c.turmaCompleta(`pe${++n}`);
    await definir(true);
  });

  const definir = async (fechado: boolean) =>
    expect((await c.gestao.put('/historico/periodos').send({ ano: ANO, bimestre: 1, fechado })).status).toBe(204);
  const nota = (extra: object = {}, bimestre = 1) =>
    ({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, alunoId: t.alunos[0], bimestre, nota: 20, ...extra });
  const pedir = () => t.professor.post('/historico/liberacoes')
    .send({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, bimestre: 1, motivo: 'Corrigir prova' });
  const decidir = (id: number, aprovar: boolean) => c.gestao.patch(`/historico/liberacoes/${id}`).send({ aprovar });
  const justificativa = 'Prova recorrigida';

  it('mostra quais bimestres estão fechados', async () => {
    const r = await t.professor.get(`/historico/periodos/${ANO}`);
    expect(r.body.map((p: { fechado: boolean }) => p.fechado)).toEqual([true, false, false, false]);
  });

  it('o professor não altera período fechado, mas altera os abertos', async () => {
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(403);
    expect((await t.professor.put('/notas').send(nota({}, 2))).status).toBe(204);
  });

  it('pedido, aprovação e alteração com justificativa', async () => {
    const pedido = await pedir();
    expect(pedido.status).toBe(201);
    expect((await pedir()).status).toBe(409); // já há um pendente
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(403); // pendente não libera

    expect((await decidir(pedido.body.id, true)).status).toBe(204);
    expect((await decidir(pedido.body.id, false)).status).toBe(404); // já decidido
    expect((await t.professor.put('/notas').send(nota())).status).toBe(400); // falta justificar
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(204);

    const { id } = await c.dono('notas').where({ aluno_id: t.alunos[0] }).first();
    const auditoria = await c.gestao.get(`/historico/auditoria?tabela=notas&registro=${id}`);
    expect(auditoria.body).toEqual([expect.objectContaining({ valorNovo: '20', justificativa })]);
  });

  it.each([
    [47, 204],
    [49, 403],
  ])('%p horas depois da aprovação a resposta é %p', async (horas, status) => {
    const { body } = await pedir();
    await decidir(body.id, true);
    await c.dono('liberacoes').where({ id: body.id }).update({ decidida_em: new Date(Date.now() - horas * 3_600_000) });
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(status);
  });

  it('pedido recusado não libera, e dá para pedir de novo', async () => {
    const { body } = await pedir();
    expect((await decidir(body.id, false)).status).toBe(204);
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(403);
    expect((await pedir()).status).toBe(201);
  });

  it('a coordenação altera período fechado, desde que justifique', async () => {
    expect((await c.gestao.put('/notas').send(nota())).status).toBe(400);
    expect((await c.gestao.put('/notas').send(nota({ justificativa }))).status).toBe(204);
  });

  it('reaberto o período, o professor volta a alterar e não precisa pedir liberação', async () => {
    await definir(false);
    expect((await pedir()).status).toBe(409);
    expect((await t.professor.put('/notas').send(nota())).status).toBe(204);
  });

  it('remover da lista só vale para pedido já decidido e não apaga o registro', async () => {
    const { body: { id } } = await pedir();
    expect((await c.gestao.patch(`/historico/liberacoes/${id}/remover`)).status).toBe(404);
    await decidir(id, true);
    expect((await c.gestao.patch(`/historico/liberacoes/${id}/remover`)).status).toBe(204);
    expect((await t.professor.get('/historico/liberacoes')).body).toEqual([]);
    expect(await c.dono('liberacoes').where({ id }).first()).toBeDefined();
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(204); // continua valendo
  });

  it.each([
    [{ ano: ANO, bimestre: 5, fechado: true }],
    [{ ano: ANO, bimestre: 1, fechado: 'sim' }],
    [{ bimestre: 1, fechado: true }],
  ])('recusa definição inválida de período: %j', async (corpo) => {
    expect((await c.gestao.put('/historico/periodos').send(corpo)).status).toBe(400);
  });
});

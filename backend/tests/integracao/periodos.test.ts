import { ANO, criarCenario, lancarNotas, type Cenario, type Turma } from './cenario';

describe('período fechado e liberação (RN06)', () => {
  let c: Cenario;
  let t: Turma;
  let n = 0;
  const justificativa = 'Prova recorrigida';

  beforeAll(async () => { c = await criarCenario(); });
  afterAll(() => c.fechar());
  beforeEach(async () => {
    t = await c.turmaCompleta(`pe${++n}`);
    await definir(false);
    await lancarNotas(c, t, t.alunos[0], [10]);
    await definir(true);
  });

  const definir = async (fechado: boolean) =>
    expect((await c.gestao.put('/historico/periodos').send({ ano: ANO, bimestre: 1, fechado })).status).toBe(204);
  const nota = (extra: object = {}, bimestre = 1) =>
    ({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, alunoId: t.alunos[0], bimestre, nota: 20, ...extra });
  const pedir = (extra: object = {}) => t.professor.post('/notas/liberacoes').send(nota({ justificativa, ...extra }));
  const aceitar = (id: number) => c.gestao.patch(`/notas/liberacoes/${id}`).send({ aceitar: true });
  const recusar = (id: number, motivo?: string) => c.gestao.patch(`/notas/liberacoes/${id}`).send({ aceitar: false, motivo });
  const gravada = (alunoId = t.alunos[0]) => c.dono('notas').where({ aluno_id: alunoId, bimestre: 1 }).first();
  const auditoriaDaNota = async () =>
    (await c.gestao.get(`/historico/auditoria?tabela=notas&registro=${(await gravada()).id}`)).body;
  const avisos = async () => (await t.professor.get('/notas/liberacoes/avisos')).body;
  /** Pedido no formato anterior à proposta de nota: sem aluno. */
  const pedidoAntigo = async (extra: object = {}) => {
    const { id: usuarioId } = await c.dono('usuarios').where({ login: `prof.pe${n}` }).first();
    const [{ id }] = await c.dono('liberacoes').insert({
      usuario_id: usuarioId, turma_id: t.turmaId, disciplina_id: t.disciplinaId, bimestre: 1, motivo: 'Corrigir prova', ...extra,
    }).returning('id');
    return id as number;
  };

  it('mostra quais bimestres estão fechados', async () => {
    const r = await t.professor.get(`/historico/periodos/${ANO}`);
    expect(r.body.map((p: { fechado: boolean }) => p.fechado)).toEqual([true, false, false, false]);
  });

  it('o professor não altera período fechado, mas altera os abertos', async () => {
    const r = await t.professor.put('/notas').send(nota({ justificativa }));
    expect(r.status).toBe(403);
    expect(r.body.erro).toContain('Pedir liberação (período fechado)');
    expect((await t.professor.put('/notas').send(nota({}, 2))).status).toBe(204);
  });

  it.each([[undefined], [''], ['   ']])('pedido sem justificativa (%j) é recusado', async (vazia) => {
    expect((await pedir({ justificativa: vazia })).status).toBe(400);
    expect((await t.professor.get('/notas/liberacoes')).body).toEqual([]);
  });

  it('o pedido guarda a alteração proposta e não muda a nota', async () => {
    const r = await pedir({ nota: 12, recuperacao: 18 });
    expect(r.status).toBe(201);
    const [pedido] = (await c.gestao.get('/notas/liberacoes')).body.filter((p: { id: number }) => p.id === r.body.id);
    expect(pedido).toEqual(expect.objectContaining({
      solicitante: `Professor pe${n}`, aluno: `Aluno pe${n} 1`, turma: `Turma pe${n}`, disciplina: `Disciplina pe${n}`,
      bimestre: 1, notaAnterior: 10, recuperacaoAnterior: null, nota: 12, recuperacao: 18,
      motivo: justificativa, situacao: 'pendente', motivoRecusa: null,
    }));
    expect(pedido.criadaEm).toEqual(expect.any(String));
    expect(Number((await gravada()).nota)).toBe(10);
  });

  it.each([[{ nota: 26 }], [{ nota: 'vinte' }], [{ nota: 20, recuperacao: 5 }]])('pedido com nota inválida: %j', async (extra) => {
    expect((await pedir(extra)).status).toBe(400);
  });

  it('recusa pedir a mesma nota que já está lançada', async () => {
    expect((await pedir({ nota: 10 })).status).toBe(409);
  });

  it('só há um pedido pendente por aluno, disciplina e bimestre', async () => {
    expect((await pedir()).status).toBe(201);
    expect((await pedir({ nota: 22 })).status).toBe(409);
    expect((await pedir({ alunoId: t.alunos[1] })).status).toBe(201); // outro aluno pode
  });

  it('aceitar grava a nota e registra na auditoria a justificativa e quem aceitou', async () => {
    const { body: { id } } = await pedir();
    expect((await aceitar(id)).status).toBe(204);
    expect(Number((await gravada()).nota)).toBe(20);
    expect((await auditoriaDaNota()).at(-1)).toEqual(expect.objectContaining({
      campo: 'nota', valorAnterior: '10', valorNovo: '20', autor: 'coord.ficticia', justificativa,
    }));
    const [pedido] = (await t.professor.get('/notas/liberacoes')).body;
    expect(pedido).toEqual(expect.objectContaining({ situacao: 'aprovada', notaAnterior: 10, nota: 20 }));
    expect((await aceitar(id)).status).toBe(404); // já decidido
    expect((await recusar(id, 'tarde demais')).status).toBe(404);
  });

  it('aceitar um pedido cria a nota que ainda não existia', async () => {
    const { body: { id } } = await pedir({ alunoId: t.alunos[1], nota: 17 });
    expect((await aceitar(id)).status).toBe(204);
    expect(Number((await gravada(t.alunos[1])).nota)).toBe(17);
  });

  it('aceitar não libera outras alterações diretas', async () => {
    const { body: { id } } = await pedir();
    await aceitar(id);
    expect((await t.professor.put('/notas').send(nota({ justificativa, nota: 25 }))).status).toBe(403);
  });

  it.each([[undefined], [''], ['   ']])('recusar sem dizer o motivo (%j) não é permitido', async (motivo) => {
    const { body: { id } } = await pedir();
    expect((await recusar(id, motivo)).status).toBe(400);
    expect((await t.professor.get('/notas/liberacoes')).body[0].situacao).toBe('pendente');
  });

  it('recusar mantém a nota, avisa o professor com o motivo e permite pedir de novo', async () => {
    const { body: { id } } = await pedir();
    expect((await recusar(id, 'Falta anexar a prova')).status).toBe(204);
    expect(Number((await gravada()).nota)).toBe(10);
    expect(await auditoriaDaNota()).toHaveLength(1); // só o lançamento original
    expect(await avisos()).toEqual([expect.objectContaining({ id, situacao: 'recusada', motivoRecusa: 'Falta anexar a prova' })]);
    expect((await pedir()).status).toBe(201);
  });

  it('o aviso lido não volta a aparecer, e só quem pediu pode marcá-lo', async () => {
    const { body: { id } } = await pedir();
    expect((await t.professor.patch(`/historico/liberacoes/${id}/lida`)).status).toBe(404); // ainda pendente
    expect(await avisos()).toEqual([]);
    await aceitar(id);
    expect(await avisos()).toHaveLength(1);
    expect((await c.gestao.patch(`/historico/liberacoes/${id}/lida`)).status).toBe(404);
    expect((await t.professor.patch(`/historico/liberacoes/${id}/lida`)).status).toBe(204);
    expect(await avisos()).toEqual([]);
  });

  it('o aviso chega mesmo que a coordenação tire o pedido da lista', async () => {
    const { body: { id } } = await pedir();
    await recusar(id, 'Não procede');
    expect((await c.gestao.patch(`/historico/liberacoes/${id}/remover`)).status).toBe(204);
    expect(await avisos()).toHaveLength(1);
  });

  it('cada professor só pede, vê e é avisado do que é dele', async () => {
    const outra = await c.turmaCompleta(`pe${++n}x`);
    expect((await outra.professor.post('/notas/liberacoes').send(nota({ justificativa }))).status).toBe(403);
    const { body: { id } } = await pedir();
    expect((await outra.professor.get('/notas/liberacoes')).body).toEqual([]);
    expect((await t.professor.patch(`/notas/liberacoes/${id}`).send({ aceitar: true })).status).toBe(403);
    await recusar(id, 'Não procede');
    expect((await outra.professor.get('/notas/liberacoes/avisos')).body).toEqual([]);
    expect((await outra.professor.patch(`/historico/liberacoes/${id}/lida`)).status).toBe(404);
  });

  it('o pedido é só para aluno da turma, e a coordenação não precisa pedir', async () => {
    const outra = await c.turmaCompleta(`pe${++n}y`);
    expect((await pedir({ alunoId: outra.alunos[0] })).status).toBe(400);
    expect((await c.gestao.post('/notas/liberacoes').send(nota({ justificativa }))).status).toBe(403);
  });

  it('aluno com pedido de liberação não é excluído', async () => {
    await pedir({ alunoId: t.alunos[1] });
    expect((await c.gestao.delete(`/alunos/${t.alunos[1]}`)).status).toBe(409);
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

  it.each([
    [47, 204],
    [49, 403],
  ])('liberação antiga: %p horas depois da aprovação a resposta é %p', async (horas, status) => {
    const id = await pedidoAntigo();
    expect((await aceitar(id)).status).toBe(204);
    await c.dono('liberacoes').where({ id }).update({ decidida_em: new Date(Date.now() - horas * 3_600_000) });
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(status);
  });

  it('pedido antigo aparece na lista sem aluno e também pode ser recusado', async () => {
    const id = await pedidoAntigo();
    expect((await c.gestao.get('/notas/liberacoes')).body[0]).toEqual(
      expect.objectContaining({ id, aluno: null, nota: null, motivo: 'Corrigir prova' }),
    );
    expect((await recusar(id, 'Faça um pedido novo')).status).toBe(204);
    expect((await t.professor.put('/notas').send(nota({ justificativa }))).status).toBe(403);
  });

  it('remover da lista só vale para pedido já decidido e não apaga o registro', async () => {
    const id = await pedidoAntigo();
    expect((await c.gestao.patch(`/historico/liberacoes/${id}/remover`)).status).toBe(404);
    await aceitar(id);
    expect((await c.gestao.patch(`/historico/liberacoes/${id}/remover`)).status).toBe(204);
    expect((await t.professor.get('/notas/liberacoes')).body).toEqual([]);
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

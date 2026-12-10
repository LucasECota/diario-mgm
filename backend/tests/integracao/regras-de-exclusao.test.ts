import { ANO, criarCenario, fazerChamadas, lancarNotas, type Cenario } from './cenario';

describe('o que tem histórico não é excluído', () => {
  let c: Cenario;
  beforeAll(async () => { c = await criarCenario(); });
  afterAll(() => c.fechar());

  const recusa = async (caminho: string) => {
    const r = await c.gestao.delete(caminho);
    expect(r.status).toBe(409);
    return r.body.erro as string;
  };

  it('aluno e professor com chamada registrada, e a turma e a disciplina dela', async () => {
    const t = await c.turmaCompleta('chamada', 1);
    await fazerChamadas(t, [[true]]);
    for (const caminho of [`/alunos/${t.alunos[0]}`, `/professores/${t.professorId}`, `/turmas/${t.turmaId}`, `/disciplinas/${t.disciplinaId}`]) {
      expect(await recusa(caminho)).toMatch(/histórico não é apagado/);
    }
  });

  it('aluno com matrícula em mais de um ano', async () => {
    const t = await c.turmaCompleta('trajetoria', 1);
    const proxima = await c.criar('/turmas', { nome: 'Seguinte', ano: ANO + 1, turno: 'manha' });
    await c.gestao.post('/matriculas').send({ alunoId: t.alunos[0], turmaId: proxima });
    expect(await recusa(`/alunos/${t.alunos[0]}`)).toMatch(/mais de um ano/);
  });

  it('sala usada por uma turma', async () => {
    const salaId = await c.criar('/salas', { nome: 'Sala Usada', capacidade: 20 });
    await c.criar('/turmas', { nome: 'Com Sala', ano: ANO, turno: 'manha', salaId });
    expect(await recusa(`/salas/${salaId}`)).toMatch(/há turma/);
  });

  it('professor que já lançou nota, e a conta dele não sai pela lista de contas', async () => {
    const t = await c.turmaCompleta('lancou', 1);
    await t.professor.put('/notas').send({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, alunoId: t.alunos[0], bimestre: 1, nota: 20 });
    expect(await recusa(`/professores/${t.professorId}`)).toMatch(/ações registradas/);
    const { usuario_id: conta } = await c.dono('professores').where({ id: t.professorId }).first();
    expect(await recusa(`/acesso/usuarios/${conta}`)).toMatch(/cadastro dele/);
  });

  it('coordenador que já agiu no sistema', async () => {
    const id = await c.criar('/acesso/usuarios', { nome: 'Ativo', login: 'coord.ativo', senha: 'senha-ficticia', papel: 'gestao' });
    const t = await c.turmaCompleta('agiu', 1);
    const sessao = await c.como('coord.ativo');
    await lancarNotas({ ...c, gestao: sessao }, t, t.alunos[0], [20]);
    expect(await recusa(`/acesso/usuarios/${id}`)).toMatch(/Use Desativar/);
  });

  it('registro inexistente responde 404', async () => {
    expect((await c.gestao.delete('/alunos/999999')).status).toBe(404);
    expect((await c.gestao.delete('/inexistente/1')).status).toBe(404);
  });
});

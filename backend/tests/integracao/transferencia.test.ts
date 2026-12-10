import { CadastroRepositorio } from '../../src/modulos/cadastro/repositorio/cadastroRepositorio';
import { ANO, criarCenario, fazerChamadas, lancarNotas, SENHA, type Cenario, type Turma } from './cenario';

describe('transferência de turma entre professores', () => {
  let c: Cenario;
  let t: Turma;
  let novoId: number;

  const ativos = () => c.dono('vinculos')
    .where({ turma_id: t.turmaId, disciplina_id: t.disciplinaId, ativo: true })
    .pluck('professor_id');
  const pedido = () => ({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, professorId: novoId });

  beforeAll(async () => {
    c = await criarCenario();
    t = await c.turmaCompleta('transf');
    novoId = await c.criar('/professores', { nome: 'Professor Novo', login: 'prof.novo', senha: SENHA });
    await lancarNotas(c, t, t.alunos[0], [20]);
    await fazerChamadas(t, [[true], [false]]);
  });

  afterAll(() => c.fechar());

  it('sem a opção de transferir, a turma ocupada continua recusada', async () => {
    for (const transferir of [undefined, false, 'true']) {
      const r = await c.gestao.post('/vinculos').send({ ...pedido(), transferir });
      expect(r.status).toBe(409);
    }
    expect(await ativos()).toEqual([t.professorId]);
  });

  it('só a coordenação transfere', async () => {
    const r = await t.professor.post('/vinculos').send({ ...pedido(), transferir: true });
    expect(r.status).toBe(403);
    expect(await ativos()).toEqual([t.professorId]);
  });

  it('não transfere para quem já tem a turma', async () => {
    const r = await c.gestao.post('/vinculos').send({ ...pedido(), professorId: t.professorId, transferir: true });
    expect(r.status).toBe(409);
    expect(await ativos()).toEqual([t.professorId]);
  });

  it('o limite de turmas vale para quem recebe, e a turma fica com o professor antigo', async () => {
    const lotadoId = await c.criar('/professores', { nome: 'Professor Lotado', login: 'prof.lotado', senha: SENHA });
    for (let i = 1; i <= 6; i++) {
      const turmaId = await c.criar('/turmas', { nome: `Extra ${i}`, ano: ANO, turno: 'tarde' });
      await c.criar('/vinculos', { turmaId, disciplinaId: t.disciplinaId, professorId: lotadoId });
    }
    const r = await c.gestao.post('/vinculos').send({ ...pedido(), professorId: lotadoId, transferir: true });
    expect(r.status).toBe(409);
    expect(r.body.erro).toMatch(/máximo por professor/);
    expect(await ativos()).toEqual([t.professorId]);
  });

  it('se o vínculo novo falhar, o antigo não é inativado', async () => {
    const repositorio = new CadastroRepositorio(c.app);
    await expect(repositorio.transferirVinculo(t.vinculoId, t.turmaId, t.disciplinaId, 999999)).rejects.toThrow();
    expect(await ativos()).toEqual([t.professorId]);
  });

  it('transfere a turma sem tocar nas notas e chamadas já registradas', async () => {
    const registros = async () => ({
      notas: await c.dono('notas').orderBy('id'),
      aulas: await c.dono('aulas').orderBy('id'),
      presencas: await c.dono('presencas').orderBy(['aula_id', 'aluno_id']),
    });
    const antes = await registros();

    await c.criar('/vinculos', { ...pedido(), transferir: true });

    expect(await ativos()).toEqual([novoId]);
    expect((await c.dono('vinculos').where({ id: t.vinculoId }).first()).ativo).toBe(false);
    expect(await registros()).toEqual(antes);

    const doAntigo = await t.professor.get('/vinculos');
    expect(doAntigo.body).toEqual([]);
    const doNovo = await (await c.como('prof.novo')).get('/vinculos');
    expect(doNovo.body).toMatchObject([{ turmaId: t.turmaId, disciplinaId: t.disciplinaId }]);
  });

  it('professor com disciplina inexistente é recusado sem deixar conta para trás', async () => {
    const corpo = { nome: 'Professor Sem Sobra', login: 'prof.sobra', senha: SENHA };
    const r = await c.gestao.post('/professores').send({ ...corpo, disciplinaId: 999999 });
    expect(r.status).toBe(400);
    expect(await c.dono('usuarios').where({ login: corpo.login })).toEqual([]);
    await c.criar('/professores', { ...corpo, disciplinaId: t.disciplinaId });
  });
});

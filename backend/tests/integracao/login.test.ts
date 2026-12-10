import request from 'supertest';
import { AcessoServico } from '../../src/modulos/acesso/servicos/acessoServico';
import { UsuarioRepositorio } from '../../src/modulos/acesso/repositorio/usuarioRepositorio';
import { criarCenario, SENHA, type Cenario, type Turma } from './cenario';

describe('login e permissões', () => {
  let c: Cenario;
  let minha: Turma;
  let alheia: Turma;

  beforeAll(async () => {
    c = await criarCenario();
    minha = await c.turmaCompleta('minha');
    alheia = await c.turmaCompleta('alheia');
  });
  afterAll(() => c.fechar());

  const entrar = (corpo: object) => request(c.servidor).post('/acesso/login').send(corpo);

  it('entra com login e senha certos e não devolve a senha', async () => {
    const r = await entrar({ login: 'prof.minha', senha: SENHA });
    expect(r.status).toBe(200);
    expect(r.body.token).toEqual(expect.any(String));
    expect(r.body.usuario).toEqual({ id: expect.any(Number), login: 'prof.minha', nome: 'Professor minha', papel: 'professor' });
  });

  it('ignora maiúsculas e espaços no login, mas não na senha', async () => {
    expect((await entrar({ login: '  Prof.Minha ', senha: SENHA })).status).toBe(200);
    expect((await entrar({ login: 'prof.minha', senha: SENHA.toUpperCase() })).status).toBe(401);
  });

  it.each([
    ['senha errada', { login: 'prof.minha', senha: 'senha-errada' }],
    ['login inexistente', { login: 'professor', senha: SENHA }],
    ['sem senha', { login: 'prof.minha' }],
    ['sem login', { senha: SENHA }],
    ['corpo vazio', {}],
  ])('recusa com a mesma mensagem: %s', async (_caso, corpo) => {
    const r = await entrar(corpo);
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ erro: 'Login ou senha inválidos.' });
  });

  it('não aceita dois cadastros com o mesmo login', async () => {
    const r = await c.gestao.post('/acesso/usuarios').send({ nome: 'Outro', login: 'PROF.MINHA', senha: SENHA, papel: 'professor' });
    expect(r.status).toBe(409);
  });

  it('conta desativada não entra e a sessão aberta deixa de valer', async () => {
    const id = await c.criar('/acesso/usuarios', { nome: 'Conta Temporaria', login: 'temporaria', senha: SENHA, papel: 'gestao' });
    const sessao = await c.como('temporaria');
    expect((await sessao.get('/acesso/eu')).status).toBe(200);

    expect((await c.gestao.patch(`/acesso/usuarios/${id}`).send({ ativo: false })).status).toBe(204);
    expect((await entrar({ login: 'temporaria', senha: SENHA })).status).toBe(401);
    expect((await sessao.get('/acesso/eu')).status).toBe(401);

    expect((await c.gestao.patch(`/acesso/usuarios/${id}`).send({ ativo: true })).status).toBe(204);
    expect((await entrar({ login: 'temporaria', senha: SENHA })).status).toBe(200);
  });

  it('desativar o cadastro do professor bloqueia o acesso dele, e reativar devolve', async () => {
    const t = await c.turmaCompleta('desligado', 0);
    expect((await c.gestao.patch(`/professores/${t.professorId}`).send({ ativo: false })).status).toBe(200);
    expect((await entrar({ login: 'prof.desligado', senha: SENHA })).status).toBe(401);
    expect((await c.gestao.patch(`/professores/${t.professorId}`).send({ ativo: true })).status).toBe(200);
    expect((await entrar({ login: 'prof.desligado', senha: SENHA })).status).toBe(200);
  });

  it('ninguém desativa a própria conta', async () => {
    const eu = (await c.gestao.get('/acesso/eu')).body;
    expect((await c.gestao.patch(`/acesso/usuarios/${eu.id}`).send({ ativo: false })).status).toBe(409);
  });

  it.each(['', 'Bearer', 'Bearer qualquer-coisa', 'Bearer 1.9999999999999.assinatura-falsa', 'Basic abc'])(
    'sem sessão válida responde 401: "%s"',
    async (cabecalho) => {
      expect((await request(c.servidor).get('/vinculos').set('Authorization', cabecalho)).status).toBe(401);
    },
  );

  it('a sessão vale por 8 horas', async () => {
    let agora = Date.UTC(2025, 5, 10, 8);
    const acesso = new AcessoServico(new UsuarioRepositorio(c.app), 'segredo-de-teste', () => agora);
    const { token } = await acesso.entrar({ login: 'prof.minha', senha: SENHA });
    agora += 8 * 60 * 60 * 1000;
    await expect(acesso.autenticar(token)).resolves.toMatchObject({ login: 'prof.minha' });
    agora += 1;
    await expect(acesso.autenticar(token)).rejects.toThrow(/expirada/);
  });

  it.each([
    ['get', '/alunos'],
    ['post', '/alunos'],
    ['post', '/turmas'],
    ['put', '/turmas/1'],
    ['patch', '/turmas/1'],
    ['delete', '/turmas/1'],
    ['post', '/vinculos'],
    ['patch', '/vinculos/1/inativar'],
    ['post', '/matriculas'],
    ['get', '/acesso/usuarios'],
    ['post', '/acesso/usuarios'],
    ['patch', '/acesso/usuarios/1'],
    ['delete', '/acesso/usuarios/1'],
    ['put', '/historico/periodos'],
    ['patch', '/notas/liberacoes/1'],
    ['patch', '/historico/liberacoes/1/remover'],
    ['get', '/historico/auditoria?tabela=notas&registro=1'],
    ['get', '/documentos/boletim?turmaId=1'],
    ['get', '/documentos/historico?alunoId=1'],
  ] as const)('professor não faz ação da coordenação: %s %s', async (metodo, caminho) => {
    expect((await minha.professor[metodo](caminho).send({})).status).toBe(403);
  });

  it('professor só vê as próprias turmas', async () => {
    const r = await minha.professor.get('/vinculos');
    expect(r.body.map((v: { turmaId: number }) => v.turmaId)).toEqual([minha.turmaId]);
    expect((await c.gestao.get('/vinculos')).body.length).toBeGreaterThan(1);
  });

  it('professor não lê nem lança nada em turma de outro', async () => {
    const chave = { turmaId: alheia.turmaId, disciplinaId: alheia.disciplinaId };
    const consulta = `turmaId=${chave.turmaId}&disciplinaId=${chave.disciplinaId}`;
    const respostas = await Promise.all([
      minha.professor.get(`/notas?${consulta}`),
      minha.professor.get(`/notas/ano?turmaId=${chave.turmaId}`),
      minha.professor.put('/notas').send({ ...chave, alunoId: alheia.alunos[0], bimestre: 1, nota: 20 }),
      minha.professor.get(`/chamadas?${consulta}`),
      minha.professor.post('/chamadas').send({
        ...chave, data: '2025-03-10', aula: 1, presencas: alheia.alunos.map((alunoId) => ({ alunoId, presente: true })),
      }),
      minha.professor.post('/notas/liberacoes')
        .send({ ...chave, alunoId: alheia.alunos[0], bimestre: 1, nota: 20, justificativa: 'teste' }),
    ]);
    expect(respostas.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
    expect(await c.dono('notas').where({ turma_id: chave.turmaId })).toEqual([]);
    expect(await c.dono('aulas').where({ turma_id: chave.turmaId })).toEqual([]);
  });
});

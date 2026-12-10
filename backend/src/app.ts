// Composição da aplicação: único lugar que liga repositórios, serviços e rotas dos módulos.
import express, { type ErrorRequestHandler } from 'express';
import type { Knex } from 'knex';
import { ErroAplicacao } from './erros';
import { UsuarioRepositorio } from './modulos/acesso/repositorio/usuarioRepositorio';
import { acessoRotas, exigirLogin, exigirPapel, usuarioDe } from './modulos/acesso/rotas/acessoRotas';
import { AcessoServico } from './modulos/acesso/servicos/acessoServico';
import { NotaRepositorio } from './modulos/avaliacao/repositorio/notaRepositorio';
import { avaliacaoRotas } from './modulos/avaliacao/rotas/avaliacaoRotas';
import { AvaliacaoServico } from './modulos/avaliacao/servicos/avaliacaoServico';
import { LiberacaoServico } from './modulos/avaliacao/servicos/liberacaoServico';
import { CadastroRepositorio } from './modulos/cadastro/repositorio/cadastroRepositorio';
import { cadastroRotas } from './modulos/cadastro/rotas/cadastroRotas';
import { CadastroServico } from './modulos/cadastro/servicos/cadastroServico';
import { boletimRotas } from './modulos/documentos/rotas/boletimRotas';
import { BoletimServico } from './modulos/documentos/servicos/boletimServico';
import { GeradorPdfMake } from './modulos/documentos/servicos/geradorPdfMake';
import { FrequenciaRepositorio } from './modulos/frequencia/repositorio/frequenciaRepositorio';
import { frequenciaRotas } from './modulos/frequencia/rotas/frequenciaRotas';
import { FrequenciaServico } from './modulos/frequencia/servicos/frequenciaServico';
import { HistoricoRepositorio } from './modulos/historico-auditoria/repositorio/historicoRepositorio';
import { exclusaoRotas } from './modulos/historico-auditoria/rotas/exclusaoRotas';
import { historicoRotas } from './modulos/historico-auditoria/rotas/historicoRotas';
import { ExclusaoServico } from './modulos/historico-auditoria/servicos/exclusaoServico';
import { HistoricoServico } from './modulos/historico-auditoria/servicos/historicoServico';

// Violações de restrição do PostgreSQL (corridas entre requisições).
const ERROS_DO_BANCO: Record<string, [number, string]> = {
  '23505': [409, 'Já existe um registro com esses dados.'],
  '23503': [400, 'Registro relacionado não existe.'],
};

const ERROS_DE_RESTRICAO: Record<string, [number, string]> = {
  turmas_sala_ocupada: [409, 'Essa sala acabou de ser ocupada por outra turma. Escolha outra sala.'],
  liberacoes_pedido_pendente: [409, 'Já existe um pedido pendente para esse aluno, disciplina e bimestre.'],
};

const tratarErros: ErrorRequestHandler = (erro, _req, res, _next) => {
  if (erro instanceof ErroAplicacao) {
    res.status(erro.status).json({ erro: erro.message });
    return;
  }
  if (erro?.type === 'entity.parse.failed') {
    res.status(400).json({ erro: 'JSON inválido.' });
    return;
  }
  const doBanco = ERROS_DE_RESTRICAO[erro?.constraint] ?? ERROS_DO_BANCO[erro?.code];
  if (doBanco) {
    res.status(doBanco[0]).json({ erro: doBanco[1] });
    return;
  }
  console.error(erro);
  res.status(500).json({ erro: 'Erro interno.' });
};

export function criarAcesso(db: Knex): AcessoServico {
  return new AcessoServico(new UsuarioRepositorio(db));
}

export function criarApp(db: Knex, acesso: AcessoServico = criarAcesso(db)): express.Express {
  const app = express();
  app.use(express.json());

  app.get('/saude', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const login = exigirLogin(acesso);
  const cadastros = new CadastroRepositorio(db);
  const registrosDeAula = new FrequenciaRepositorio(db);
  const registrosDeNota = new NotaRepositorio(db);
  const historicos = new HistoricoRepositorio(db);
  const cadastro = new CadastroServico(cadastros, acesso);
  const historico = new HistoricoServico(historicos, cadastro);
  const frequencia = new FrequenciaServico(registrosDeAula, cadastro, historico);
  const avaliacao = new AvaliacaoServico(registrosDeNota, cadastro, frequencia, historico);
  const liberacoes = new LiberacaoServico(registrosDeNota, avaliacao, historico);
  const exclusao = new ExclusaoServico(historicos, cadastros, registrosDeNota, registrosDeAula,
    new UsuarioRepositorio(db), process.env.GESTAO_LOGIN?.toLowerCase());

  const boletim = new BoletimServico(cadastro, avaliacao, frequencia, new GeradorPdfMake());
  const guardas = { login, gestao: exigirPapel('gestao'), usuarioDe };

  app.use('/acesso', acessoRotas(acesso));
  app.use('/documentos', boletimRotas(boletim, guardas));
  app.use('/chamadas', frequenciaRotas(frequencia, login));
  app.use('/notas', avaliacaoRotas(avaliacao, liberacoes, guardas));
  app.use('/historico', historicoRotas(historico, guardas));
  app.use('/', exclusaoRotas(exclusao, guardas));
  app.use('/', cadastroRotas(cadastro, login)); // por último: tem a rota genérica /:entidade

  app.use(tratarErros);
  return app;
}

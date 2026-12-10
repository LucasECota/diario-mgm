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
import { historicoRotas } from './modulos/historico-auditoria/rotas/historicoRotas';
import { HistoricoServico } from './modulos/historico-auditoria/servicos/historicoServico';

// Violações de restrição do PostgreSQL (corridas entre requisições).
const ERROS_DO_BANCO: Record<string, [number, string]> = {
  '23505': [409, 'Já existe um registro com esses dados.'],
  '23503': [400, 'Registro relacionado não existe.'],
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
  const doBanco = erro?.constraint === 'turmas_sala_ocupada'
    ? ([409, 'Essa sala acabou de ser ocupada por outra turma. Escolha outra sala.'] as const)
    : ERROS_DO_BANCO[erro?.code];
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
  const cadastro = new CadastroServico(new CadastroRepositorio(db), acesso);
  const historico = new HistoricoServico(new HistoricoRepositorio(db), cadastro);
  const frequencia = new FrequenciaServico(new FrequenciaRepositorio(db), cadastro, historico);
  const avaliacao = new AvaliacaoServico(new NotaRepositorio(db), cadastro, frequencia, historico);

  const boletim = new BoletimServico(cadastro, avaliacao, frequencia, new GeradorPdfMake());
  const guardas = { login, gestao: exigirPapel('gestao'), usuarioDe };

  app.use('/acesso', acessoRotas(acesso));
  app.use('/documentos', boletimRotas(boletim, guardas));
  app.use('/chamadas', frequenciaRotas(frequencia, login));
  app.use('/notas', avaliacaoRotas(avaliacao, login));
  app.use('/historico', historicoRotas(historico, guardas));
  app.use('/', cadastroRotas(cadastro, login)); // por último: tem a rota genérica /:entidade

  app.use(tratarErros);
  return app;
}

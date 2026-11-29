import { Router, type Request, type RequestHandler } from 'express';
import { ErroNaoAutenticado, ErroPermissao } from '../../../erros';
import { inteiro, objeto } from '../../../validacao';
import type { Papel, Usuario } from '../dominio/usuario';
import type { AcessoServico } from '../servicos/acessoServico';

export type { Usuario };

export function usuarioDe(req: Request): Usuario {
  const u = (req as Request & { usuario?: Usuario }).usuario;
  if (!u) throw new ErroNaoAutenticado();
  return u;
}

export function exigirLogin(servico: AcessoServico): RequestHandler {
  return async (req, _res, next) => {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new ErroNaoAutenticado();
    (req as Request & { usuario?: Usuario }).usuario = await servico.autenticar(token);
    next();
  };
}

export function exigirPapel(...papeis: Papel[]): RequestHandler {
  return (req, _res, next) => {
    if (!papeis.includes(usuarioDe(req).papel)) throw new ErroPermissao();
    next();
  };
}

export function acessoRotas(servico: AcessoServico): Router {
  const rotas = Router();
  const login = exigirLogin(servico);
  const gestao = exigirPapel('gestao');

  rotas.post('/login', async (req, res) => {
    res.json(await servico.entrar(req.body));
  });
  rotas.get('/eu', login, (req, res) => {
    res.json(usuarioDe(req));
  });
  rotas.get('/usuarios', login, gestao, async (_req, res) => {
    res.json(await servico.listarContas());
  });
  rotas.post('/usuarios', login, gestao, async (req, res) => {
    res.status(201).json(await servico.criarConta(req.body));
  });
  rotas.patch('/usuarios/:id', login, gestao, async (req, res) => {
    await servico.definirAtivo(inteiro(req.params.id, 'id'), objeto(req.body).ativo, usuarioDe(req));
    res.status(204).end();
  });
  return rotas;
}

import { Router, type RequestHandler } from 'express';
import { inteiro, objeto, texto } from '../../../validacao';
import type { Autor, HistoricoServico } from '../servicos/historicoServico';

// A autenticação vem pronta de app.ts: este módulo não depende de Acesso.
export interface Guardas {
  login: RequestHandler;
  gestao: RequestHandler;
  usuarioDe: (req: Parameters<RequestHandler>[0]) => Autor;
}

export function historicoRotas(servico: HistoricoServico, { login, gestao, usuarioDe }: Guardas): Router {
  const rotas = Router();

  rotas.get('/periodos/:ano', login, async (req, res) => {
    res.json(await servico.periodos(inteiro(req.params.ano, 'ano')));
  });
  rotas.put('/periodos', login, gestao, async (req, res) => {
    await servico.definirPeriodo(usuarioDe(req), req.body);
    res.status(204).end();
  });
  rotas.get('/liberacoes', login, async (req, res) => {
    res.json(await servico.liberacoes(usuarioDe(req)));
  });
  rotas.post('/liberacoes', login, async (req, res) => {
    res.status(201).json(await servico.solicitarLiberacao(usuarioDe(req), req.body));
  });
  rotas.patch('/liberacoes/:id', login, gestao, async (req, res) => {
    await servico.decidirLiberacao(usuarioDe(req), inteiro(req.params.id, 'id'), objeto(req.body).aprovar);
    res.status(204).end();
  });
  rotas.patch('/liberacoes/:id/remover', login, gestao, async (req, res) => {
    await servico.removerLiberacao(usuarioDe(req), inteiro(req.params.id, 'id'));
    res.status(204).end();
  });
  rotas.get('/auditoria', login, gestao, async (req, res) => {
    res.json(await servico.alteracoesDe(texto(req.query.tabela, 'tabela'), texto(req.query.registro, 'registro')));
  });
  return rotas;
}

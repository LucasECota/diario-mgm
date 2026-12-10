import { Router, type RequestHandler } from 'express';
import { inteiro, texto } from '../../../validacao';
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
  // Criar, listar e decidir pedidos ficam em /notas/liberacoes (módulo Avaliação, que conhece as notas).
  rotas.patch('/liberacoes/:id/lida', login, async (req, res) => {
    await servico.marcarAvisoLido(usuarioDe(req), inteiro(req.params.id, 'id'));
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

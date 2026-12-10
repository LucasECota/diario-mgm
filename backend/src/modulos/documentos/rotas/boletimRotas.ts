import { Router, type Request, type RequestHandler } from 'express';
import { inteiro } from '../../../validacao';
import type { BoletimServico, Solicitante } from '../servicos/boletimServico';

// A autenticação vem pronta de app.ts: este módulo não depende de Acesso.
export interface Guardas {
  login: RequestHandler;
  gestao: RequestHandler;
  usuarioDe: (req: Request) => Solicitante;
}

export function boletimRotas(servico: BoletimServico, { login, gestao, usuarioDe }: Guardas): Router {
  const rotas = Router();

  rotas.get('/boletim', login, gestao, async (req, res) => {
    const alunoId = req.query.alunoId === undefined ? undefined : inteiro(req.query.alunoId, 'aluno');
    const pdf = await servico.gerarBoletim(usuarioDe(req), inteiro(req.query.turmaId, 'turma'), alunoId);
    res.type('application/pdf').attachment('boletim.pdf').send(pdf);
  });
  rotas.get('/historico', login, gestao, async (req, res) => {
    const pdf = await servico.gerarHistorico(usuarioDe(req), inteiro(req.query.alunoId, 'aluno'));
    res.type('application/pdf').attachment('historico.pdf').send(pdf);
  });
  return rotas;
}

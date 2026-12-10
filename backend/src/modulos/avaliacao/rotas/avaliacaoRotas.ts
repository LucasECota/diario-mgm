import { Router, type RequestHandler } from 'express';
import { inteiro } from '../../../validacao';
import { usuarioDe } from '../../acesso/rotas/acessoRotas';
import type { AvaliacaoServico } from '../servicos/avaliacaoServico';

export function avaliacaoRotas(servico: AvaliacaoServico, login: RequestHandler): Router {
  const rotas = Router();

  rotas.put('/', login, async (req, res) => {
    await servico.lancarNota(usuarioDe(req), req.body);
    res.status(204).end();
  });
  rotas.get('/', login, async (req, res) => {
    const turmaId = inteiro(req.query.turmaId, 'turma');
    res.json(await servico.quadroDaTurma(usuarioDe(req), turmaId, inteiro(req.query.disciplinaId, 'disciplina')));
  });
  rotas.get('/ano', login, async (req, res) => {
    res.json(await servico.anoDaTurma(usuarioDe(req), inteiro(req.query.turmaId, 'turma')));
  });
  return rotas;
}

import { Router, type RequestHandler } from 'express';
import { inteiro } from '../../../validacao';
import { usuarioDe } from '../../acesso/rotas/acessoRotas';
import type { FrequenciaServico } from '../servicos/frequenciaServico';

export function frequenciaRotas(servico: FrequenciaServico, login: RequestHandler): Router {
  const rotas = Router();

  rotas.post('/', login, async (req, res) => {
    res.status(201).json(await servico.registrarChamada(usuarioDe(req), req.body));
  });
  rotas.get('/', login, async (req, res) => {
    const turmaId = inteiro(req.query.turmaId, 'turma');
    res.json(await servico.chamadas(usuarioDe(req), turmaId, inteiro(req.query.disciplinaId, 'disciplina')));
  });
  rotas.get('/:id', login, async (req, res) => {
    res.json(await servico.chamada(usuarioDe(req), inteiro(req.params.id, 'id')));
  });
  rotas.put('/:id', login, async (req, res) => {
    await servico.corrigirChamada(usuarioDe(req), inteiro(req.params.id, 'id'), req.body);
    res.status(204).end();
  });
  return rotas;
}

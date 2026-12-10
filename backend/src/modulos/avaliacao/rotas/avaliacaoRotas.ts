import { Router, type RequestHandler } from 'express';
import { inteiro } from '../../../validacao';
import { usuarioDe } from '../../acesso/rotas/acessoRotas';
import type { AvaliacaoServico } from '../servicos/avaliacaoServico';
import type { LiberacaoServico } from '../servicos/liberacaoServico';

export function avaliacaoRotas(servico: AvaliacaoServico, liberacoes: LiberacaoServico,
  { login, gestao }: { login: RequestHandler; gestao: RequestHandler }): Router {
  const rotas = Router();

  rotas.get('/liberacoes', login, async (req, res) => {
    res.json(await liberacoes.listar(usuarioDe(req)));
  });
  rotas.get('/liberacoes/avisos', login, async (req, res) => {
    res.json(await liberacoes.avisos(usuarioDe(req)));
  });
  rotas.post('/liberacoes', login, async (req, res) => {
    res.status(201).json(await liberacoes.pedir(usuarioDe(req), req.body));
  });
  rotas.patch('/liberacoes/:id', login, gestao, async (req, res) => {
    await liberacoes.decidir(usuarioDe(req), inteiro(req.params.id, 'id'), req.body);
    res.status(204).end();
  });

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

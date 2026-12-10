import { Router, type RequestHandler } from 'express';
import { ErroNaoEncontrado } from '../../../erros';
import { inteiro, objeto } from '../../../validacao';
import { exigirPapel, usuarioDe } from '../../acesso/rotas/acessoRotas';
import { ehEntidade, type Entidade } from '../dominio/entidades';
import type { CadastroServico } from '../servicos/cadastroServico';

function entidadeDe(nome: unknown): Entidade {
  if (typeof nome !== 'string' || !ehEntidade(nome)) throw new ErroNaoEncontrado('Cadastro inexistente.');
  return nome;
}

export function cadastroRotas(servico: CadastroServico, login: RequestHandler): Router {
  const rotas = Router();
  const gestao = exigirPapel('gestao');

  // Com ?atual=1, só os vínculos do ano letivo atual (o que as telas mostram).
  rotas.get('/vinculos', login, async (req, res) => {
    res.json(await servico.vinculosDe(usuarioDe(req), req.query.atual === '1'));
  });
  rotas.post('/vinculos', login, gestao, async (req, res) => {
    res.status(201).json(await servico.vincular(req.body));
  });
  rotas.patch('/vinculos/:id/inativar', login, gestao, async (req, res) => {
    await servico.desvincular(inteiro(req.params.id, 'id'));
    res.status(204).end();
  });
  rotas.post('/matriculas', login, gestao, async (req, res) => {
    await servico.matricular(req.body);
    res.status(201).end();
  });

  // Somente a gestão cadastra, edita e inativa (e consulta os cadastros completos).
  rotas.get('/:entidade', login, gestao, async (req, res) => {
    res.json(await servico.listar(entidadeDe(req.params.entidade)));
  });
  rotas.post('/:entidade', login, gestao, async (req, res) => {
    res.status(201).json(await servico.criar(entidadeDe(req.params.entidade), req.body));
  });
  rotas.put('/:entidade/:id', login, gestao, async (req, res) => {
    res.json(await servico.editar(entidadeDe(req.params.entidade), inteiro(req.params.id, 'id'), req.body));
  });
  rotas.patch('/:entidade/:id', login, gestao, async (req, res) => {
    const id = inteiro(req.params.id, 'id');
    res.json(await servico.definirAtivo(entidadeDe(req.params.entidade), id, objeto(req.body).ativo, usuarioDe(req)));
  });

  return rotas;
}

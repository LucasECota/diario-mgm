import { Router } from 'express';
import { ErroNaoEncontrado } from '../../../erros';
import { inteiro } from '../../../validacao';
import { ehEntidade } from '../../cadastro/dominio/entidades';
import type { ExclusaoServico } from '../servicos/exclusaoServico';
import type { Guardas } from './historicoRotas';

export function exclusaoRotas(servico: ExclusaoServico, { login, gestao, usuarioDe }: Guardas): Router {
  const rotas = Router();

  rotas.delete('/acesso/usuarios/:id', login, gestao, async (req, res) => {
    await servico.excluirConta(inteiro(req.params.id, 'id'), usuarioDe(req));
    res.status(204).end();
  });
  rotas.delete('/:entidade/:id', login, gestao, async (req, res) => {
    const entidade = String(req.params.entidade);
    if (!ehEntidade(entidade)) throw new ErroNaoEncontrado('Cadastro inexistente.');
    await servico.excluirCadastro(entidade, inteiro(req.params.id, 'id'), usuarioDe(req));
    res.status(204).end();
  });
  return rotas;
}

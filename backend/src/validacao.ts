// Validações genéricas de entrada, usadas pelos domínios dos módulos.
import { ErroValidacao } from './erros';

export function objeto(entrada: unknown): Record<string, unknown> {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) {
    throw new ErroValidacao('Dados inválidos.');
  }
  return entrada as Record<string, unknown>;
}

export function texto(valor: unknown, campo: string, maximo = 200): string {
  const limpo = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ') : '';
  if (limpo.length === 0) throw new ErroValidacao(`O campo ${campo} é obrigatório.`);
  if (limpo.length > maximo) throw new ErroValidacao(`O campo ${campo} deve ter no máximo ${maximo} caracteres.`);
  return limpo;
}

export function inteiro(valor: unknown, campo: string, minimo = 1, maximo = 2_147_483_647): number {
  const n = typeof valor === 'string' && /^\d+$/.test(valor) ? Number(valor) : valor;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < minimo || n > maximo) {
    throw new ErroValidacao(`O campo ${campo} deve ser um número inteiro entre ${minimo} e ${maximo}.`);
  }
  return n;
}

export function data(valor: unknown, campo: string): string {
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const d = new Date(`${valor}T00:00:00Z`);
    if (!Number.isNaN(d.getTime()) && d.toISOString().startsWith(valor)) return valor;
  }
  throw new ErroValidacao(`O campo ${campo} deve ser uma data no formato AAAA-MM-DD.`);
}

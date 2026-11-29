// Segredo do módulo Acesso: como a senha é guardada (scrypt com sal).
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function gerarHash(senha: string): string {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${scryptSync(senha, sal, 64).toString('hex')}`;
}

export function conferir(senha: string, hash: string): boolean {
  const [sal, esperado] = hash.split(':');
  const calculado = scryptSync(senha, Buffer.from(sal, 'hex'), 64);
  return timingSafeEqual(calculado, Buffer.from(esperado, 'hex'));
}

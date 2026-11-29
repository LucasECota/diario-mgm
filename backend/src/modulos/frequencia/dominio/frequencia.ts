// Segredo do módulo Frequência: como a frequência é calculada (RN01).
// Há uma chamada por aula; presença em qualquer chamada do dia conta como o dia todo.

export const DIAS_LETIVOS_ANO = 200;
export const FREQUENCIA_MINIMA = 75; // % dos dias

export interface RegistroPresenca {
  data: string; // AAAA-MM-DD
  presente: boolean;
}

export interface Frequencia {
  diasRegistrados: number;
  diasPresentes: number;
  faltas: number;
  /** null enquanto não houver chamada. */
  percentual: number | null;
  atingeMinimo: boolean | null;
  faltasPermitidasNoAno: number;
}

export function calcularFrequencia(registros: RegistroPresenca[]): Frequencia {
  const dias = new Map<string, boolean>();
  for (const r of registros) dias.set(r.data, (dias.get(r.data) ?? false) || r.presente);
  const diasRegistrados = dias.size;
  const diasPresentes = [...dias.values()].filter(Boolean).length;
  const vazio = diasRegistrados === 0;
  return {
    diasRegistrados,
    diasPresentes,
    faltas: diasRegistrados - diasPresentes,
    percentual: vazio ? null : Math.round((diasPresentes * 10000) / diasRegistrados) / 100,
    // comparação com inteiros, sem depender do arredondamento do percentual
    atingeMinimo: vazio ? null : diasPresentes * 100 >= FREQUENCIA_MINIMA * diasRegistrados,
    faltasPermitidasNoAno: (DIAS_LETIVOS_ANO * (100 - FREQUENCIA_MINIMA)) / 100,
  };
}

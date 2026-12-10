// Porta do padrão Adapter (seção 7 do documento de arquitetura).
// O domínio conhece só esta interface; a biblioteca de PDF fica atrás de um adaptador.

export interface PaginaPdf {
  /** Linhas de identificação acima da tabela. */
  informacoes: string[];
  /** A primeira linha é o cabeçalho. */
  tabela: string[][];
}

export interface DocumentoPdf {
  titulo: string;
  paginas: PaginaPdf[];
}

export interface GeradorPdf {
  gerar(documento: DocumentoPdf): Promise<Buffer>;
}

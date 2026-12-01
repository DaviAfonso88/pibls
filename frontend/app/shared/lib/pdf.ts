import type { TDocumentDefinitions } from "pdfmake/interfaces";

/**
 * A geração de PDF no navegador (ADR-015): o `pdfmake` e as fontes dele (cerca de 1 MB) só entram quando a pessoa pede
 * o arquivo, pelo `import()` daqui. Nada deste módulo carrega a biblioteca antes disso.
 */

/** O que usamos do `pdfmake`: criar o documento e pedir o arquivo. */
interface PdfMakeApi {
  createPdf(
    definition: TDocumentDefinitions,
    tableLayouts?: undefined,
    fonts?: undefined,
    vfs?: Record<string, string>,
  ): { getBlob(callback: (blob: Blob) => void): void };
}

/**
 * O `pdfmake` e as fontes são módulos UMD: dependendo do empacotador, o conteúdo vem em `default` ou direto no módulo. O
 * `as` é a única forma de ler as duas formas; quem chama diz o tipo que o pacote promete (os `.d.ts` do pacote não
 * descrevem o `default`).
 */
function unwrapDefault<T extends object>(module: unknown): T {
  const wrapped = module as { default?: T };
  return wrapped.default ?? (module as T);
}

/**
 * Gera o PDF e o devolve como arquivo para baixar. As fontes (Roboto, com acentos) vão no argumento do `createPdf`:
 * assim a geração não depende de variável global da biblioteca.
 */
export async function renderPdf(definition: TDocumentDefinitions): Promise<Blob> {
  const [pdfModule, fontsModule] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);
  const pdfMake = unwrapDefault<PdfMakeApi>(pdfModule);
  const vfs = unwrapDefault<Record<string, string>>(fontsModule);

  return new Promise<Blob>((resolve, reject) => {
    try {
      pdfMake.createPdf(definition, undefined, undefined, vfs).getBlob(resolve);
    } catch (error) {
      reject(error instanceof Error ? error : new Error("Falha ao gerar o PDF."));
    }
  });
}

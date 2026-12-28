/**
 * Utilitário de Processamento e Compressão Inteligente de Fotografias
 * Permite fotos de até 10 MB do dispositivo (câmera/galeria) com compressão
 * em alta fidelidade para armazenamento otimizado e descompressão nítida para impressão/PDF.
 */

export interface ImageProcessingResult {
  sucesso: boolean;
  dataUrl?: string;
  erro?: string;
  tamanhoOriginalBytes?: number;
  tamanhoComprimidoBytes?: number;
  largura?: number;
  altura?: number;
}

const LIMITE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Processa e comprime uma fotografia de estudante ou funcionário mantendo proporção e alta nitidez
 */
export async function processarFotoUpload(
  file: File,
  maxDimensao = 1200,
  qualidade = 0.90
): Promise<ImageProcessingResult> {
  if (!file) {
    return { sucesso: false, erro: 'Nenhum ficheiro selecionado.' };
  }

  // Validação de tipo MIME
  if (!file.type.startsWith('image/')) {
    return { sucesso: false, erro: 'O ficheiro selecionado não é uma imagem válida (PNG, JPG, JPEG, WEBP).' };
  }

  // Validação de limite estrito de 10 MB
  if (file.size > LIMITE_MAX_BYTES) {
    const tamanhoMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      sucesso: false,
      erro: `A imagem selecionada possui ${tamanhoMb} MB, excedendo o limite máximo permitido de 10 MB.`
    };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();

    reader.onerror = () => {
      resolve({ sucesso: false, erro: 'Falha ao ler o ficheiro no dispositivo.' });
    };

    reader.onload = (e) => {
      const src = e.target?.result;
      if (typeof src !== 'string') {
        resolve({ sucesso: false, erro: 'Erro na conversão de imagem.' });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({ sucesso: false, erro: 'Não foi possível decodificar a imagem.' });
      };

      img.onload = () => {
        try {
          let { width, height } = img;

          // Se a imagem for maior que a dimensão máxima (1200px), redimensionar mantendo proporção
          if (width > maxDimensao || height > maxDimensao) {
            if (width > height) {
              height = Math.round((height * maxDimensao) / width);
              width = maxDimensao;
            } else {
              width = Math.round((width * maxDimensao) / height);
              height = maxDimensao;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(width, 100);
          canvas.height = Math.max(height, 100);

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            // Fallback para imagem original se canvas não estiver disponível
            resolve({
              sucesso: true,
              dataUrl: src,
              tamanhoOriginalBytes: file.size,
              tamanhoComprimidoBytes: file.size,
              largura: img.width,
              altura: img.height
            });
            return;
          }

          // Ativar interpolação bicúbica de alta qualidade
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Fundo branco para garantir transparência tratada como fundo neutro
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Desenhar imagem redimensionada
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          // Exportar em JPEG de alta qualidade (ou PNG se original for PNG pequeno)
          const outputFormat = file.type === 'image/png' && file.size < 500 * 1024 ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(outputFormat, qualidade);

          const comprimidoAproxBytes = Math.round((dataUrl.length * 3) / 4);

          resolve({
            sucesso: true,
            dataUrl,
            tamanhoOriginalBytes: file.size,
            tamanhoComprimidoBytes: comprimidoAproxBytes,
            largura: canvas.width,
            altura: canvas.height
          });
        } catch (err: any) {
          console.warn('[ImageCompressor] Falha no canvas, usando imagem direta:', err);
          resolve({
            sucesso: true,
            dataUrl: src,
            tamanhoOriginalBytes: file.size,
            tamanhoComprimidoBytes: file.size,
            largura: img.width,
            altura: img.height
          });
        }
      };

      img.src = src;
    };

    reader.readAsDataURL(file);
  });
}

export interface OpcoesQualidadeAssinatura {
  maxDimensao?: number;
  removerFundoBranco?: boolean;
  recortarMargens?: boolean;
  realcarContraste?: boolean;
  corTinta?: 'original' | 'preto' | 'azul_caneta';
  limiarFundo?: number;
}

/**
 * Pipeline inteligente de alta nitidez para assinaturas digitais em canvas:
 * 1. Aumenta resolução (padrão 1200px) para impressão e PDF nítidos
 * 2. Remove fundo branco/acinzentado de fotos de papel com transição suave (anti-aliasing)
 * 3. Realça levemente o traço da tinta (opcionalmente recolorindo para preto ou azul caneta)
 * 4. Recorta margens vazias automaticamente para enquadrar melhor na linha da folha
 */
function processarImagemAssinaturaEmCanvas(
  img: HTMLImageElement,
  fallbackSrc: string,
  tamanhoOriginalBytes: number,
  opcoes: OpcoesQualidadeAssinatura = {}
): ImageProcessingResult {
  const {
    maxDimensao = 1200,
    removerFundoBranco = true,
    recortarMargens = true,
    realcarContraste = true,
    corTinta = 'original',
    limiarFundo = 225
  } = opcoes;

  try {
    let { width, height } = img;
    if (width <= 0 || height <= 0) {
      return { sucesso: true, dataUrl: fallbackSrc, tamanhoOriginalBytes, tamanhoComprimidoBytes: tamanhoOriginalBytes };
    }

    // Preservar alta resolução até maxDimensao (upscale leve apenas se imagem for minúscula)
    const maxOrig = Math.max(width, height);
    if (maxOrig > maxDimensao) {
      const ratio = maxDimensao / maxOrig;
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    } else if (maxOrig < 600) {
      const scaleUp = Math.min(2, 600 / maxOrig);
      width = Math.round(width * scaleUp);
      height = Math.round(height * scaleUp);
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(width, 60);
    canvas.height = Math.max(height, 30);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { sucesso: true, dataUrl: fallbackSrc, largura: img.width, altura: img.height };
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    const totalPixels = canvas.width * canvas.height;

    // Detectar se a imagem já possui transparência significativa
    let pixelsTransparentes = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 200) pixelsTransparentes++;
    }
    const jaTransparente = pixelsTransparentes > totalPixels * 0.05;

    // Estimar luminosidade média de fundo nos cantos caso não seja transparente
    let fundoLim = limiarFundo;
    if (removerFundoBranco && !jaTransparente) {
      const amostras: number[] = [];
      const w = canvas.width;
      const h = canvas.height;
      const pontos = [
        [2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3],
        [Math.floor(w / 2), 2], [Math.floor(w / 2), h - 3],
        [2, Math.floor(h / 2)], [w - 3, Math.floor(h / 2)]
      ];
      pontos.forEach(([px, py]) => {
        const cx = Math.max(0, Math.min(w - 1, px));
        const cy = Math.max(0, Math.min(h - 1, py));
        const idx = (cy * w + cx) * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        amostras.push(lum);
      });
      amostras.sort((a, b) => a - b);
      const medianaFundo = amostras[Math.floor(amostras.length / 2)] ?? 255;
      if (medianaFundo >= 165) {
        fundoLim = Math.min(242, Math.max(150, medianaFundo - 18));
      } else {
        fundoLim = 256; // fundo escuro, não remover automaticamente
      }
    }

    const fadeStart = Math.max(80, fundoLim - 55);
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];
        let a = data[i + 3];

        if (a < 10) continue;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (removerFundoBranco && !jaTransparente && fundoLim <= 250) {
          if (lum >= fundoLim) {
            a = 0;
          } else if (lum > fadeStart) {
            const fator = (fundoLim - lum) / (fundoLim - fadeStart);
            // Curva suave para bordas limpas sem serrilhado nem halo cinzento
            a = Math.round(a * Math.pow(fator, 1.35));
          }
        }

        if (a >= 15) {
          if (realcarContraste) {
            // Escurecer levemente o traço para ficar nítido em impressão A4
            const escurecer = (c: number) => Math.max(0, Math.min(255, Math.round((c - 128) * 1.28 + 112)));
            r = escurecer(r);
            g = escurecer(g);
            b = escurecer(b);
            if (jaTransparente && a > 40) {
              a = Math.min(255, Math.round(a * 1.15));
            }
          }

          if (corTinta === 'preto') {
            const cinza = Math.max(0, Math.min(45, Math.round(lum * 0.25)));
            r = cinza;
            g = cinza;
            b = cinza;
          } else if (corTinta === 'azul_caneta') {
            const base = Math.max(0, Math.min(1, lum / 180));
            r = Math.round(14 + base * 22);
            g = Math.round(44 + base * 48);
            b = Math.round(148 + base * 56);
          }

          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = a;

          if (a >= 25) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        } else {
          data[i + 3] = 0;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    let outCanvas = canvas;
    if (recortarMargens && maxX > minX && maxY > minY) {
      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      // Só recortar se houver margem relevante para ganhar enquadramento
      const temMargem =
        minX > canvas.width * 0.03 ||
        minY > canvas.height * 0.03 ||
        canvas.width - maxX > canvas.width * 0.03 ||
        canvas.height - maxY > canvas.height * 0.03;
      if (temMargem && boxW >= 16 && boxH >= 8) {
        const pad = Math.max(6, Math.round(Math.max(boxW, boxH) * 0.035));
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(canvas.width - sx, boxW + pad * 2);
        const sh = Math.min(canvas.height - sy, boxH + pad * 2);

        const trimmed = document.createElement('canvas');
        trimmed.width = Math.max(sw, 40);
        trimmed.height = Math.max(sh, 20);
        const tCtx = trimmed.getContext('2d');
        if (tCtx) {
          tCtx.imageSmoothingEnabled = true;
          tCtx.imageSmoothingQuality = 'high';
          tCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
          outCanvas = trimmed;
        }
      }
    }

    const dataUrl = outCanvas.toDataURL('image/png');
    return {
      sucesso: true,
      dataUrl,
      tamanhoOriginalBytes,
      tamanhoComprimidoBytes: Math.round((dataUrl.length * 3) / 4),
      largura: outCanvas.width,
      altura: outCanvas.height
    };
  } catch {
    return { sucesso: true, dataUrl: fallbackSrc, largura: img.width, altura: img.height };
  }
}

/**
 * Processa uma imagem de assinatura digital em alta resolução preservando transparência (PNG),
 * removendo fundo de papel branco e recortando margens vazias automaticamente.
 */
export async function processarAssinaturaUpload(
  file: File,
  maxDimensao = 1200,
  opcoesExtra: Omit<OpcoesQualidadeAssinatura, 'maxDimensao'> = {}
): Promise<ImageProcessingResult> {
  if (!file) {
    return { sucesso: false, erro: 'Nenhum ficheiro selecionado.' };
  }
  if (!file.type.startsWith('image/')) {
    return { sucesso: false, erro: 'Selecione uma imagem válida (preferencialmente PNG transparente).' };
  }
  if (file.size > LIMITE_MAX_BYTES) {
    const tamanhoMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      sucesso: false,
      erro: `A imagem selecionada possui ${tamanhoMb} MB, excedendo o limite de 10 MB.`
    };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ sucesso: false, erro: 'Falha ao ler o ficheiro.' });
    reader.onload = (e) => {
      const src = e.target?.result;
      if (typeof src !== 'string') {
        resolve({ sucesso: false, erro: 'Erro na leitura da imagem.' });
        return;
      }
      const img = new Image();
      img.onerror = () => resolve({ sucesso: false, erro: 'Não foi possível decodificar a assinatura.' });
      img.onload = () => {
        resolve(
          processarImagemAssinaturaEmCanvas(img, src, file.size, {
            maxDimensao,
            removerFundoBranco: true,
            recortarMargens: true,
            realcarContraste: true,
            ...opcoesExtra
          })
        );
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Otimiza uma assinatura já guardada (dataUrl/URL): limpa fundo de papel, recorta margens
 * e realça o traço em PNG transparente de alta nitidez.
 */
export async function otimizarAssinaturaExistente(
  src: string,
  opcoes: OpcoesQualidadeAssinatura = {}
): Promise<ImageProcessingResult> {
  const trimmed = (src || '').trim();
  if (!trimmed) {
    return { sucesso: false, erro: 'Nenhuma assinatura carregada para otimizar.' };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve({ sucesso: false, erro: 'Não foi possível otimizar esta imagem de assinatura.' });
    img.onload = () => {
      resolve(
        processarImagemAssinaturaEmCanvas(img, trimmed, Math.round((trimmed.length * 3) / 4), {
          maxDimensao: 1200,
          removerFundoBranco: true,
          recortarMargens: true,
          realcarContraste: true,
          ...opcoes
        })
      );
    };
    img.src = trimmed;
  });
}

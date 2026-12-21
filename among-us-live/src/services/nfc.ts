export type NfcResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

type NdefReadingEvent = { serialNumber: string };

type NdefReaderInstance = {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  addEventListener: (
    type: 'reading' | 'readingerror',
    listener: (event: NdefReadingEvent) => void,
    options?: { once?: boolean },
  ) => void;
};

type NdefReaderConstructor = new () => NdefReaderInstance;

// Web NFC solo funciona en Chrome para Android y en contexto seguro (HTTPS o localhost).
export function isWebNfcSupported(): boolean {
  return typeof window !== 'undefined' && 'NDEFReader' in window;
}

/**
 * Lee el identificador de una pulsera NFC.
 * Si el dispositivo no soporta NFC, usa un campo de texto como modo de prueba.
 */
export async function readWristbandId(): Promise<NfcResult> {
  if (!isWebNfcSupported()) {
    const typed = window.prompt(
      'NFC no disponible en este dispositivo. Introduce el identificador de la pulsera (modo prueba):',
    );

    if (!typed?.trim()) {
      return { ok: false, message: 'Lectura cancelada.' };
    }

    return { ok: true, id: typed.trim() };
  }

  const NdefReader = (window as unknown as { NDEFReader: NdefReaderConstructor })
    .NDEFReader;
  const reader = new NdefReader();
  const controller = new AbortController();

  try {
    await reader.scan({ signal: controller.signal });
  } catch {
    return {
      ok: false,
      message: 'No se pudo activar el NFC. Revisa que tengas el permiso concedido.',
    };
  }

  return new Promise<NfcResult>((resolve) => {
    reader.addEventListener(
      'reading',
      (event) => {
        controller.abort();
        resolve({ ok: true, id: event.serialNumber });
      },
      { once: true },
    );

    reader.addEventListener(
      'readingerror',
      () => {
        controller.abort();
        resolve({
          ok: false,
          message: 'No se pudo leer la pulsera. Acércala de nuevo.',
        });
      },
      { once: true },
    );
  });
}

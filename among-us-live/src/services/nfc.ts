export type NfcResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

type NdefRecord = { recordType: string; data?: DataView };

type NdefReadingEvent = {
  serialNumber: string;
  message?: { records: NdefRecord[] };
};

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

function getReaderConstructor(): NdefReaderConstructor {
  return (window as unknown as { NDEFReader: NdefReaderConstructor }).NDEFReader;
}

/**
 * Lee el identificador de una pulsera NFC (su número de serie).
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

  const reader = new (getReaderConstructor())();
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
          message: 'No se pudo leer la etiqueta. Acércala de nuevo.',
        });
      },
      { once: true },
    );
  });
}

// Decodifica un registro de texto NDEF (formato estándar: byte de estado, idioma, texto).
function decodeTextRecord(record: NdefRecord): string | null {
  if (record.recordType !== 'text' || !record.data) return null;

  const bytes = new Uint8Array(record.data.buffer, record.data.byteOffset, record.data.byteLength);
  const languageLength = bytes[0] & 0x3f;
  return new TextDecoder().decode(bytes.slice(1 + languageLength)).trim();
}

/**
 * Lee el código de un minijuego grabado como texto NDEF en una etiqueta NFC
 * (por ejemplo "TASK:calibrate").
 */
export async function readNfcCode(): Promise<NfcResult> {
  if (!isWebNfcSupported()) {
    return {
      ok: false,
      message: 'NFC no disponible en este dispositivo. Usa el escaneo QR.',
    };
  }

  const reader = new (getReaderConstructor())();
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
        const text = (event.message?.records ?? [])
          .map(decodeTextRecord)
          .find((value): value is string => Boolean(value));

        if (!text) {
          resolve({ ok: false, message: 'Esta etiqueta no tiene un código de juego.' });
          return;
        }

        resolve({ ok: true, id: text });
      },
      { once: true },
    );

    reader.addEventListener(
      'readingerror',
      () => {
        controller.abort();
        resolve({
          ok: false,
          message: 'No se pudo leer la etiqueta. Acércala de nuevo.',
        });
      },
      { once: true },
    );
  });
}

import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { readNfcCode } from '../services/nfc';

type CodeScannerProps = {
  // Recibe el texto del código (de NFC o QR).
  onCode: (code: string) => void;
  onClose: () => void;
};

type Mode = 'choose' | 'qr';

export default function CodeScanner({ onCode, onClose }: CodeScannerProps) {
  const [mode, setMode] = useState<Mode>('choose');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // Guardamos la función en una referencia para no reiniciar la cámara en cada render.
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  // Escaneo QR con la cámara del dispositivo.
  useEffect(() => {
    if (mode !== 'qr') return;

    let active = true;
    let frame = 0;
    let stream: MediaStream | null = null;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
      } catch {
        setMessage('No se pudo acceder a la cámara. Revisa los permisos del navegador.');
        return;
      }

      const video = videoRef.current;
      if (!video || !active) return;

      video.srcObject = stream;
      await video.play();

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });

      function tick() {
        if (!active) return;

        if (context && video && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(image.data, image.width, image.height);

          if (code?.data) {
            active = false;
            onCodeRef.current(code.data.trim());
            return;
          }
        }

        frame = requestAnimationFrame(tick);
      }

      tick();
    }

    start();

    return () => {
      active = false;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [mode]);

  async function handleNfc() {
    setMessage('');
    setBusy(true);
    const result = await readNfcCode();
    setBusy(false);

    if (!result.ok) {
      setMessage(result.message);
      return;
    }

    onCode(result.id);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1600,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 20,
        background: '#07080c',
      }}
    >
      <h2 style={{ margin: 0 }}>Escanear código</h2>
      <p style={{ margin: 0, color: '#aaa', textAlign: 'center' }}>
        Acerca la pulsera de la tarea o apunta la cámara al código QR.
      </p>

      {mode === 'choose' && (
        <div style={{ display: 'grid', gap: 12, width: 'min(320px, 100%)' }}>
          <button
            type="button"
            className="landing__button landing__button--primary"
            disabled={busy}
            onClick={handleNfc}
          >
            {busy ? 'Acerca la etiqueta…' : 'Escanear NFC'}
          </button>
          <button
            type="button"
            className="landing__button landing__button--secondary"
            onClick={() => setMode('qr')}
          >
            Escanear QR
          </button>
        </div>
      )}

      {mode === 'qr' && (
        <video
          ref={videoRef}
          playsInline
          muted
          style={{ width: 'min(360px, 100%)', borderRadius: 12, background: '#000' }}
        />
      )}

      {message && (
        <p role="alert" style={{ margin: 0, color: '#ff9aa2', textAlign: 'center' }}>
          {message}
        </p>
      )}

      <button
        type="button"
        className="landing__button landing__button--secondary"
        onClick={mode === 'qr' ? () => setMode('choose') : onClose}
      >
        {mode === 'qr' ? 'Volver' : 'Cancelar'}
      </button>
    </div>
  );
}

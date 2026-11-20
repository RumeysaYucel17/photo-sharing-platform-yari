import { useCallback, useRef, useState } from 'react';
import Webcam from 'react-webcam';

/** Ön kamerayla selfie. Kamera açılamazsa telefonun kendi kamera uygulamasına düşer. */
export default function Selfie({ onCapture, busy }) {
  const cam = useRef(null);
  const file = useRef(null);
  const [camError, setCamError] = useState(false);
  const [ready, setReady] = useState(false);

  const shoot = useCallback(async () => {
    const dataUrl = cam.current?.getScreenshot({ width: 960, height: 1280 });
    if (!dataUrl) return;
    const blob = await (await fetch(dataUrl)).blob();
    onCapture(blob, dataUrl);
  }, [onCapture]);

  const pick = (e) => {
    const f = e.target.files?.[0];
    if (f) onCapture(f, URL.createObjectURL(f));
    e.target.value = '';
  };

  return (
    <div className="stack">
      {!camError ? (
        <div className="selfie-box">
          <Webcam
            ref={cam}
            audio={false}
            mirrored
            screenshotFormat="image/jpeg"
            screenshotQuality={0.9}
            videoConstraints={{ facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } }}
            onUserMedia={() => setReady(true)}
            onUserMediaError={() => setCamError(true)}
          />
          <div className="oval" />
        </div>
      ) : (
        <div className="alert info">Kamera açılamadı. Aşağıdaki düğmeyle telefonunuzun kamerasından selfie çekebilirsiniz.</div>
      )}
      {!camError && (
        <button className="btn primary block lg" onClick={shoot} disabled={!ready || busy}>
          {busy ? 'Fotoğraflarınız aranıyor…' : ready ? 'Selfie çek' : 'Kamera açılıyor…'}
        </button>
      )}
      <button className={`btn block ${camError ? 'primary lg' : 'ghost'}`} onClick={() => file.current.click()} disabled={busy}>
        {camError ? 'Selfie çek' : 'Kamera uygulamasıyla çek / galeriden seç'}
      </button>
      <input ref={file} type="file" accept="image/*" capture="user" hidden onChange={pick} />
    </div>
  );
}

import { useEffect, useState } from 'react';

const TIPS = [
  'Calentando la arepa…',
  'Tip: en los cruces en T hay que voltear, el muro no perdona.',
  'Tip: súbase a las busetas por las rampas amarillas.',
  'Tip: la empanada aguanta un golpe. Cómasela con ají.',
  'Tip: correr limpio sube el multiplicador cada 20 segundos.',
  'Tip: en el aire, ↓ lo baja de una.',
];

export function LoadingScreen() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setI((n) => (n + 1) % TIPS.length), 2200);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="loading" data-ui>
      <div className="logo logo-small">
        <span className="logo-nea">NEA</span>
        <span className="logo-runner">RUNNER</span>
      </div>
      <div className="loading-bar">
        <div />
      </div>
      <p key={i} className="loading-tip">
        {TIPS[i]}
      </p>
    </div>
  );
}

export function WebGLError({ message }: { message: string }) {
  return (
    <div className="loading" data-ui>
      <div className="logo logo-small">
        <span className="logo-nea">NEA</span>
        <span className="logo-runner">RUNNER</span>
      </div>
      <p className="error-text">{message}</p>
      <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
        Recargar
      </button>
    </div>
  );
}

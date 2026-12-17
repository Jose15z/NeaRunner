export function LoadingScreen() {
  return (
    <div className="loading" data-ui>
      <div className="logo logo-small">
        <span className="logo-nea">NEA</span>
        <span className="logo-runner">RUNNER</span>
      </div>
      <div className="loading-bar">
        <div />
      </div>
      <p>Calentando la arepa…</p>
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

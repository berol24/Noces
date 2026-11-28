export function PageLoader({ account = false }: { account?: boolean }) {
  return (
    <div className={account ? "spin-page spin-account" : "spin-page"} role="status" aria-live="polite">
      <div className="spin-stack">
        <div className="spin-mark" aria-hidden="true">
          <i />
          <i />
        </div>
        {account ? <p className="spin-wait">Chargement en cours… Merci de patienter.</p> : <span className="sr-only">Chargement</span>}
      </div>
    </div>
  );
}

export function ButtonSpinner() {
  return <span className="spin-dot" aria-hidden="true" />;
}

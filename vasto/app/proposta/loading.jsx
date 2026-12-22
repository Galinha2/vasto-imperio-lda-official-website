import s from './loading.module.css';

export default function ProposalLoading() {
  return (
    <div className={s.page}>
      <header className={s.header}>
        <img src="/logo.png" alt="Vasto Império" width="108" height="72" />
        <span>Proposta privada</span>
      </header>
      <section className={s.content} role="status" aria-live="polite" aria-busy="true">
        <div className={s.illustration} aria-hidden="true">
          <div className={s.orbit} />
          <div className={s.document}>
            <span className={s.documentLabel}>A SUA PROPOSTA</span>
            <span className={s.line} />
            <span className={s.shortLine} />
            <svg viewBox="0 0 140 70" fill="none">
              <path d="M18 61V10M70 61V10M122 61V10" stroke="#0879c0" strokeWidth="4" strokeLinecap="round" />
              <path d="M18 19H122M18 39H122M18 59H122" stroke="#ff5500" strokeWidth="3" strokeLinecap="round" />
              <path d="M20 21L68 37M72 41L120 57M20 41L68 57M72 21L120 37" stroke="#d8decf" strokeWidth="2" />
            </svg>
            <span className={s.documentFooter} />
          </div>
          <span className={s.spark} />
        </div>
        <p className={s.eyebrow}>CADA DETALHE CONTA</p>
        <h1>Estamos a preparar<br />a sua proposta<span>.</span></h1>
        <p className={s.description}>A reunir o seu orçamento, os desenhos e as condições<br className={s.desktopBreak} /> para que possa analisar tudo com tranquilidade.</p>
        <div className={s.progress} aria-hidden="true"><span /></div>
        <p className={s.caption}>O seu projeto, num só lugar.</p>
      </section>
      <footer className={s.footer}>Vasto Império Lda. <span>Uma solução pensada para o seu espaço.</span></footer>
    </div>
  );
}

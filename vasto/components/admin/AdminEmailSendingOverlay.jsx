import styles from './QuoteEmailButton.module.css';

export default function AdminEmailSendingOverlay({ title = 'A enviar o email', text = 'Estamos a enviar a mensagem e os anexos ao cliente.' }) {
  return <div className={styles.sendingOverlay} role="status" aria-live="polite" aria-atomic="true">
    <div className={styles.sendingContent}>
      <span className={styles.sendingSpinner} aria-hidden="true"><span /></span>
      <p className={styles.sendingBrand}>Vasto Império</p>
      <h2 className={styles.sendingTitle}>{title}</h2>
      <p className={styles.sendingText}>{text}</p>
      <div className={styles.sendingProgress} aria-hidden="true"><span /></div>
      <p className={styles.sendingHint}>Mantenha esta janela aberta. Deve demorar apenas alguns instantes.</p>
    </div>
  </div>;
}

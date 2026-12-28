import styles from './BrandedSendingOverlay.module.css';

const morphTiming = {
  dur: '5.2s',
  repeatCount: 'indefinite',
  calcMode: 'spline',
  keyTimes: '0;0.25;0.5;0.76;1',
  keySplines: '.4 0 .2 1;.4 0 .2 1;.4 0 .2 1;.4 0 .2 1',
};

export default function BrandedSendingOverlay({ title, text, hint = 'Mantenha esta janela aberta. Deve demorar apenas alguns instantes.' }) {
  return (
    <div className={styles.overlay} role="status" aria-live="polite" aria-atomic="true">
      <div className={styles.content}>
        <div className={styles.scene} aria-hidden="true">
          <svg className={styles.illustration} viewBox="0 0 232 164" fill="none">
            <defs>
              <linearGradient id="sendingSurface" x1="116" y1="16" x2="116" y2="138" gradientUnits="userSpaceOnUse">
                <stop stopColor="#fff" />
                <stop offset="1" stopColor="#F3F8FC" />
              </linearGradient>
              <radialGradient id="sendingShadow" cx="0" cy="0" r="1" gradientTransform="matrix(0 8 -58 0 116 142)" gradientUnits="userSpaceOnUse">
                <stop stopColor="#315D78" stopOpacity=".15" />
                <stop offset="1" stopColor="#315D78" stopOpacity="0" />
              </radialGradient>
            </defs>
            <ellipse cx="116" cy="142" rx="58" ry="8" fill="url(#sendingShadow)" />

            <path className={styles.sheet} d="M88 25C88 20.6 91.6 17 96 17H142C146.4 17 150 20.6 150 25V127C150 131.4 146.4 135 142 135H96C91.6 135 88 131.4 88 127V25Z">
              <animate attributeName="d" {...morphTiming} values="M88 25C88 20.6 91.6 17 96 17H142C146.4 17 150 20.6 150 25V127C150 131.4 146.4 135 142 135H96C91.6 135 88 131.4 88 127V25Z;M88 25C88 20.6 91.6 17 96 17H142C146.4 17 150 20.6 150 25V127C150 131.4 146.4 135 142 135H96C91.6 135 88 131.4 88 127V25Z;M51 58C51 53.6 54.6 50 59 50H173C177.4 50 181 53.6 181 58V122C181 126.4 177.4 130 173 130H59C54.6 130 51 126.4 51 122V58Z;M51 58C51 53.6 54.6 50 59 50H173C177.4 50 181 53.6 181 58V122C181 126.4 177.4 130 173 130H59C54.6 130 51 126.4 51 122V58Z;M88 25C88 20.6 91.6 17 96 17H142C146.4 17 150 20.6 150 25V127C150 131.4 146.4 135 142 135H96C91.6 135 88 131.4 88 127V25Z" />
            </path>

            <path className={styles.rule} d="M101 52C111 52 126 52 137 52">
              <animate attributeName="d" {...morphTiming} values="M101 52C111 52 126 52 137 52;M101 52C111 52 126 52 137 52;M59 62C72 73 96 93 115 106;M59 62C72 73 96 93 115 106;M101 52C111 52 126 52 137 52" />
            </path>
            <path className={styles.rule} d="M101 68C111 68 126 68 137 68">
              <animate attributeName="d" {...morphTiming} values="M101 68C111 68 126 68 137 68;M101 68C111 68 126 68 137 68;M117 106C137 92 160 73 173 62;M117 106C137 92 160 73 173 62;M101 68C111 68 126 68 137 68" />
            </path>
            <path className={styles.accentRule} d="M101 84C109 84 119 84 128 84">
              <animate attributeName="d" {...morphTiming} values="M101 84C109 84 119 84 128 84;M101 84C109 84 119 84 128 84;M60 116C85 116 147 116 172 116;M60 116C85 116 147 116 172 116;M101 84C109 84 119 84 128 84" />
            </path>
          </svg>
        </div>
        <p className={styles.brand}>Vasto <span>Império</span></p>
        <h2 key={title} className={styles.title}>{title}</h2>
        <p key={text} className={styles.text}>{text}</p>
        <div className={styles.progress} aria-hidden="true"><span /></div>
        <p className={styles.hint}>{hint}</p>
      </div>
    </div>
  );
}

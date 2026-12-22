import { proposalReviewStatus } from "@/lib/proposal-review-status.mjs";
import { IoCallOutline, IoArrowDownOutline, IoDocumentAttachOutline } from 'react-icons/io5';
import { proposalCurrency as money } from '@/lib/proposal-terms.mjs';
import s from './ProposalThanks.module.css';
export default function ProposalThanks({ accepted, animate = false, emailStatus = 'pending', approvalEmailStatus = 'pending' }) {
  const status = proposalReviewStatus(accepted);
  const approved = status === 'approved', rejected = status === 'rejected';
  return <section id="resposta-registada" tabIndex={-1} role="status" className={`${s.card} ${animate ? s.celebrate : ''}`}>
    <div className={s.particles} aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <span key={index} style={{ '--i': index }} />)}</div>
    <div className={s.seal} aria-hidden="true"><svg viewBox="0 0 80 80" fill="none"><circle cx="40" cy="40" r="34" /><path d="M24 41L35 52L57 29" /></svg></div>
    <p className={s.eyebrow}>{approved ? 'ENCOMENDA ACEITE · A INICIAR PREPARAÇÃO' : rejected ? 'ADJUDICAÇÃO POR ESCLARECER' : 'ADJUDICAÇÃO RECEBIDA · EM ANÁLISE'}</p>
    <h2>{approved ? <>A sua encomenda<br />foi aceite</> : rejected ? <>Vamos esclarecer<br />a sua adjudicação</> : <>Obrigado por escolher<br />a Vasto Império</>}<span>.</span></h2>
    <p className={s.message}>{approved ? 'Confirmámos a sua adjudicação e o comprovativo. Estamos a começar a preparar a encomenda e entraremos em contacto consigo para combinar a entrega.' : rejected ? 'Não foi possível aprovar a adjudicação. Contacte a nossa equipa para esclarecer os dados enviados e os próximos passos.' : 'Recebemos a sua adjudicação e o comprovativo. Vamos analisar os dados enviados. Assim que confirmarmos, iniciaremos o processamento da encomenda e será notificado por email.'}</p>
    <div className={s.receipt}><div><span>MODALIDADE ESCOLHIDA</span><strong>{accepted.paymentMethod === 'phased' ? 'Pagamento de 1/3 na adjudicação' : 'Pagamento da totalidade'}</strong></div><b>{money.format(accepted.dueNow)}</b>{accepted.proof && <p><IoDocumentAttachOutline /><span>{accepted.proof.name}</span><em>{approved ? 'Comprovativo validado' : rejected ? 'Necessita de esclarecimento' : 'Recebido · em análise'}</em></p>}</div>
    <div className={s.steps} aria-label="Estado da adjudicação"><div><span>✓</span>Adjudicação recebida</div><div className={approved ? s.stepDone : ''}><span>{approved ? '✓' : '2'}</span>{approved ? 'Comprovativo validado' : 'Análise pela equipa'}</div><div className={approved ? s.stepDone : ''}><span>{approved ? '✓' : '3'}</span>{approved ? 'Preparação iniciada' : 'Preparação após aprovação'}</div></div>
    <p className={s.invoice}>{approved ? <>{accepted.paymentMethod === 'phased' ? 'A fatura será enviada após a liquidação do último pagamento.' : 'Enviaremos a sua fatura após esta confirmação.'} {approvalEmailStatus === 'sent' || (!accepted.review?.at && emailStatus === 'sent') ? 'Enviámos para o email indicado a confirmação de aceitação da encomenda.' : 'A confirmação da aceitação será enviada para o email indicado.'}</> : rejected ? 'A sua adjudicação e o comprovativo mantêm-se guardados para consulta pela equipa.' : emailStatus === 'sent' ? 'Enviámos um agradecimento por email a confirmar a receção do pedido. A aceitação da encomenda será comunicada após análise.' : 'Receberá um agradecimento por email. A aceitação da encomenda será comunicada após análise.'}</p>
    <p className={s.help}>Prefere falar connosco agora? Estamos disponíveis para ajudar.</p>
    <a className={s.call} href="tel:+351928348117"><IoCallOutline />Ligar à nossa equipa<span>+351 928 348 117</span></a>
    <small className={s.network}>Chamada para a rede móvel nacional</small>
    <a className={s.continue} href="#orcamento">Continuar a consultar a proposta <IoArrowDownOutline /></a>
  </section>;
}

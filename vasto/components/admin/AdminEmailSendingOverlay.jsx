import BrandedSendingOverlay from '@/components/loadings/BrandedSendingOverlay';

export default function AdminEmailSendingOverlay({ title = 'A enviar o email', text = 'Estamos a enviar a mensagem e os anexos ao cliente.' }) {
  return <BrandedSendingOverlay title={title} text={text} />;
}

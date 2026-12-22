import ProposalPage from '@/components/proposals/ProposalPage';
import { getProposal } from '@/lib/admin/proposals.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'A sua proposta', description: 'Consulte a sua proposta privada da Vasto Império.', robots: { index: false, follow: false, nocache: true }, referrer: 'no-referrer' };
export default async function Page({ params }) {
  const { id, token } = await params;
  let initial = null, initialError = '';
  try { initial = await getProposal(id, token); }
  catch (error) { initialError = error.status ? error.message : 'Não foi possível abrir a proposta. Tente novamente ou contacte a nossa equipa.'; }
  return <ProposalPage initial={initial} initialError={initialError} id={id} token={token} />;
}

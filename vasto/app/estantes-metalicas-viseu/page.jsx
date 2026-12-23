import ServiceAreaPage from "@/components/commercial/ServiceAreaPage";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "Racks e Estantes Metálicas em Viseu",
  description: "Configure racks industriais, estantes picking e soluções metálicas de armazenagem para o seu espaço em Viseu. Peça orçamento à Vasto Império.",
  path: "/estantes-metalicas-viseu",
});

export default function ViseuPage() {
  return <ServiceAreaPage city="Viseu" region="Apoio em Viseu e região" intro="Ajudamos empresas, oficinas e espaços comerciais em Viseu a escolher estantes e sistemas de armazenagem adequados ao que precisam de guardar e à forma como trabalham." localNote="Partilhe as dimensões do espaço, as cargas e as condições de acesso. A disponibilidade, a entrega e a montagem são confirmadas na proposta para cada local." />;
}

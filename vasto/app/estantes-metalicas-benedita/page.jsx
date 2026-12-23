import ServiceAreaPage from "@/components/commercial/ServiceAreaPage";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "Racks e Estantes Metálicas na Benedita",
  description: "Racks industriais, estantes picking e soluções de armazenagem na Benedita. Conheça os produtos e peça uma proposta à Vasto Império.",
  path: "/estantes-metalicas-benedita",
});

export default function BeneditaPage() {
  return <ServiceAreaPage city="Benedita" region="Sede · Benedita" intro="Com sede na Benedita, a Vasto Império trabalha com racks para paletes, estantes picking, estantes de carga ligeira e equipamento de armazém." localNote="Se quiser visitar-nos, contacte primeiro a equipa para confirmar a localização e a disponibilidade. Para uma proposta, envie as medidas do espaço, a mercadoria e as necessidades de entrega ou montagem." />;
}

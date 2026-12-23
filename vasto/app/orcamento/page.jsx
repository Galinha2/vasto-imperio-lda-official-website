import ContactDetails from "@/components/contacts/ContactDetails";
import ContactHeader from "@/components/contacts/ContactHeader";
import ContactForm from "@/components/contacts/ContactForm";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "Apoio ao Cliente e Contactos",
  description: "Contacte a Vasto Império para apoio sobre estantes, racks, configurações e encomendas. Fale com a equipa por telefone ou email.",
  path: "/orcamento",
});

export default function CustomerSupportPage() {
  return (
    <main className="bg-[#f5f5f7] pt-[76px]">
      <ContactHeader />
      <ContactDetails />
      <ContactForm />
    </main>
  );
}

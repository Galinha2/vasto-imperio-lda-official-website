import Link from "next/link";
import content from "@/assets/contentpt.json";
import Galeria from "@/components/galeria/Galeria";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "Instalações de Racks e Estantes em Clientes",
  description: "Veja fotografias de instalações de racks industriais, estantes picking e estantes de carga ligeira fornecidas pela Vasto Império.",
  path: "/projetos",
  image: "/og-vasto-imperio.png",
});

const categories = [
  { id: "racks-industriais", label: "Racks industriais", description: "Soluções de armazenagem para paletes e cargas pesadas." },
  { id: "estantes-picking", label: "Estantes picking", description: "Soluções para arrumação e recolha manual de produtos." },
  { id: "estante-carga-ligeira", label: "Estantes de carga ligeira", description: "Estantes para organização manual de espaços de trabalho." },
];

export default function ProjectsPage() {
  const products = content.productsShowcase.products;
  const galleries = categories.map(category => ({ ...category, product: products.find(product => product.id === category.id) })).filter(item => item.product?.galeria?.length);
  return (
    <main className="bg-[#f5f5f7] px-5 pb-16 pt-[90px] sm:px-8 sm:pt-28 lg:pb-24">
      <div className="mx-auto max-w-[1320px]">
        <nav aria-label="Navegação estrutural" className="mb-7 text-sm text-[#7a7a80]"><Link href="/" className="hover:text-[#0879c0]">Início</Link><span className="mx-2">/</span><span className="text-[#4e4e53]">Instalações em clientes</span></nav>
        <header className="max-w-4xl"><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#0879c0]">Vasto Império · No terreno</p><h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-.05em] text-[#1d1d1f] sm:text-5xl lg:text-6xl">Instalações de estantes e racks em clientes</h1><p className="mt-5 text-base leading-7 text-[#62686f] sm:text-lg">Veja exemplos de soluções instaladas. Selecione uma fotografia para a ampliar e navegar pela galeria.</p></header>
        <div className="mt-10 space-y-12">{galleries.map(({ id, label, description, product }) => <section key={id} className="rounded-[28px] border border-[#e5e8ed] bg-white p-5 sm:p-8" aria-labelledby={`project-${id}`}><header className="mb-6 flex flex-col gap-2 border-b border-[#e9edf1] pb-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[.16em] text-[#0879c0]">Galeria de clientes</p><h2 id={`project-${id}`} className="mt-2 text-2xl font-semibold tracking-[-.035em] text-[#1d1d1f] sm:text-3xl">{label}</h2><p className="mt-2 text-sm text-[#727981]">{description}</p></div><Link href={`/${id}`} className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[#0879c0]">Conhecer a solução <span aria-hidden="true">→</span></Link></header><Galeria images={product.galeria} alt={`${label} — instalações em clientes`} language="pt" /></section>)}</div>
        <div className="mt-10 rounded-[24px] border border-[#dce8f2] bg-white p-6 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-8"><div><h2 className="text-xl font-semibold text-[#252a30]">Tem um espaço para organizar?</h2><p className="mt-2 text-sm leading-6 text-[#707880]">Fale connosco sobre as medidas, os produtos ou a solução adequada ao espaço.</p></div><Link href="/orcamento" className="mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-[#0879c0] px-6 py-3 text-sm font-semibold text-white hover:bg-[#05669f] sm:mt-0">Falar com a equipa <span className="ml-2" aria-hidden="true">→</span></Link></div>
      </div>
    </main>
  );
}

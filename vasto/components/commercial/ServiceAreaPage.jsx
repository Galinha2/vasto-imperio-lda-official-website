import Link from "next/link";

const products = [
  { title: "Racks industriais", description: "Armazenagem de paletes e cargas pesadas.", href: "/racks-industriais", image: "/produtos/1-Paleco/instalacao-racks-home.webp" },
  { title: "Estantes de picking", description: "Acesso manual a caixas, componentes e produtos.", href: "/estantes-picking", image: "/produtos/estantes-picking/clientes/picking-pintada-perspetiva.webp" },
  { title: "Estantes de carga ligeira", description: "Organização manual para arquivo, oficina ou loja.", href: "/estante-carga-ligeira", image: "/produtos/prateleiras-ligeiras/cliente-ligeiras-1.webp" },
];

export default function ServiceAreaPage({ city, region, intro, localNote }) {
  return (
    <main className="bg-[#f5f5f7] px-5 pb-16 pt-[90px] sm:px-8 sm:pt-28 lg:pb-24">
      <div className="mx-auto max-w-[1240px]">
        <nav aria-label="Navegação estrutural" className="mb-7 text-sm text-[#7a7a80]"><Link href="/" className="hover:text-[#0879c0]">Início</Link><span className="mx-2">/</span><span className="text-[#4e4e53]">Soluções em {city}</span></nav>
        <header className="rounded-[30px] border border-[#e5e5e7] bg-white p-7 sm:p-10 lg:p-14">
          <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#0879c0]">Vasto Império · {region}</p>
          <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-[1.05] tracking-[-.05em] text-[#1d1d1f] sm:text-5xl lg:text-6xl">Racks e estantes metálicas em {city}</h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-[#62686f] sm:text-lg">{intro}</p>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-[#747b83]">{localNote}</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href="/simulador/estantes" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#0879c0] px-6 py-3 text-sm font-semibold text-white hover:bg-[#05669f]">Configurar uma estante <span aria-hidden="true">→</span></Link><Link href="/orcamento" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#d6dde4] bg-white px-6 py-3 text-sm font-semibold text-[#303941] hover:bg-[#f7f9fb]">Contactar a equipa</Link></div>
        </header>
        <section className="mt-12" aria-labelledby="solutions-title">
          <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#0879c0]">Escolha por utilização</p>
          <h2 id="solutions-title" className="mt-2 text-3xl font-semibold tracking-[-.04em] text-[#1d1d1f]">Que solução precisa?</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">{products.map(product => <article key={product.href} className="overflow-hidden rounded-[24px] border border-[#e5e8ed] bg-white"><img src={product.image} alt="" loading="lazy" className="h-48 w-full object-cover"/><div className="p-5"><h3 className="text-lg font-semibold text-[#252a30]">{product.title}</h3><p className="mt-2 text-sm leading-6 text-[#727981]">{product.description}</p><Link href={product.href} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0879c0]">Ver solução <span aria-hidden="true">→</span></Link></div></article>)}</div>
        </section>
        <section className="mt-10 rounded-[24px] border border-[#dce8f2] bg-white p-6 sm:p-8" aria-labelledby="quote-info-title"><h2 id="quote-info-title" className="text-xl font-semibold text-[#242a30]">Para prepararmos uma proposta mais útil</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-[#6c747c]">Indique as medidas do espaço, o que pretende guardar, as dimensões e o peso das cargas e, se possível, envie fotografias. Assim a equipa consegue analisar melhor a configuração antes de confirmar transporte, montagem e valores.</p><div className="mt-5 flex flex-wrap gap-5 text-sm font-semibold"><Link href="/apoio-ao-projeto" className="text-[#0879c0]">Ver o que deve preparar →</Link><a href="tel:+351928348117" className="text-[#343b42]">Ligar +351 928 348 117</a></div></section>
      </div>
    </main>
  );
}

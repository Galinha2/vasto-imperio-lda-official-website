const reviews = [
  {
    name: "Tec Fix",
    rating: 5,
    quote: "Excelente qualidade de prateleiras e racks, ideais para o meu negócio. Recomendo!",
  },
  {
    name: "Figueiredo Rodrigues",
    rating: 4,
    quote: "Um estabelecimento, com muito material e ferramentas para artesãos, na área de couros e máquinas usadas.",
  },
  {
    name: "Susana Margarida",
    rating: 5,
    quote: null,
  },
];

export default function GoogleReviews() {
  return (
    <section className="border-y border-[#e5e8ed] bg-[#f5f7fa] px-5 py-16 sm:px-8 sm:py-20" aria-labelledby="google-reviews-title">
      <div className="mx-auto max-w-[1320px] overflow-hidden rounded-[32px] border border-[#e3e7ec] bg-white shadow-[0_24px_70px_rgba(29,41,57,.09)]">
        <div className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top,#fff_0%,#f8fafc_68%,#f2f5f8_100%)] px-6 py-10 text-center sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute left-1/2 top-0 h-48 w-[min(700px,100%)] -translate-x-1/2 rounded-full bg-white/80 blur-3xl" />
          <header className="relative mx-auto max-w-3xl">
            <p className="text-[10px] font-semibold uppercase tracking-[.22em] text-[#73808d]">A confiança dos nossos clientes</p>
            <h2 id="google-reviews-title" className="mt-3 text-3xl font-semibold tracking-[-.06em] text-[#17212b] sm:text-4xl">Reconhecidos por quem nos escolhe.</h2>
            <div className="mx-auto mt-7 flex w-fit items-center gap-5 rounded-[22px] border border-white bg-white/90 px-6 py-4 shadow-[0_12px_34px_rgba(36,52,68,.10)] backdrop-blur sm:px-8">
              <span className="text-5xl font-semibold leading-none tracking-[-.08em] text-[#17212b] sm:text-6xl">4,5</span>
              <span className="h-12 w-px bg-[#e6e9ed]" />
              <span className="text-left"><span className="block text-[22px] leading-none tracking-[.12em] text-[#e2a820]" aria-label="Classificação média: 4,5 em 5 estrelas">★★★★★</span><span className="mt-2 block text-xs font-medium text-[#7a838d]">6 avaliações no Google</span></span>
            </div>
          </header>
        </div>
        <div className="grid items-stretch gap-4 px-5 pb-6 sm:gap-5 sm:px-8 sm:pb-8 md:grid-cols-3 lg:px-10">
          {reviews.map((review) => (
            <a key={review.name} href="https://share.google/PWAa7ClAZIjQPPWL1" target="_blank" rel="noopener noreferrer" aria-label={`Ver a avaliação de ${review.name} no Google`} className="group relative flex min-h-[235px] flex-col rounded-[23px] border border-[#e4e8ed] bg-white px-5 pb-5 pt-6 text-left shadow-[0_4px_14px_rgba(29,41,57,.035)] transition duration-200 hover:-translate-y-1 hover:border-[#cbd5df] hover:shadow-[0_16px_34px_rgba(29,41,57,.10)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0879c0] sm:px-6 sm:pb-6">
              <span className="absolute -top-3 left-6 rounded-full border border-[#e4e8ed] bg-[#f8fafc] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.12em] text-[#6d7883]">Avaliação Google</span>
              <div className="flex items-center justify-between gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-[#eef2f6] text-base font-semibold text-[#596773]">{review.name.slice(0, 1)}</span>
                <span className="rounded-full bg-[#fff9e9] px-3 py-1.5 text-xs font-semibold text-[#72550c]">{review.rating},0 <span className="text-[#e2a820]">★</span></span>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-[#20252b]">{review.name}</h3>
              <div className="mt-2 text-[22px] leading-none tracking-[.12em] text-[#e2a820]" aria-label={`${review.rating} em 5 estrelas`}>{"★".repeat(review.rating)}<span className="text-[#e5e8ec]">{"★".repeat(5 - review.rating)}</span></div>
              {review.quote ? <blockquote className="mt-4 flex-1 text-sm leading-6 text-[#46515c]">“{review.quote}”</blockquote> : <p className="mt-4 flex-1 text-sm leading-6 text-[#89929b]">Classificação pública no Google.</p>}
              <span className="mt-5 border-t border-[#edf0f3] pt-3 text-xs font-medium text-[#74808b] transition-colors group-hover:text-[#0879c0]">Consultar esta avaliação <span aria-hidden="true">↗</span></span>
            </a>
          ))}
        </div>
        <div className="flex justify-center border-t border-[#edf0f3] px-5 py-5 sm:px-8">
          <a href="https://share.google/PWAa7ClAZIjQPPWL1" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#17212b] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2f3c48]">Ver todas as avaliações <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </section>
  );
}

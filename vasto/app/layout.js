import PublicWebsiteOnly from "@/components/proposals/PublicWebsiteOnly";
import SimulatorCartProvider from "@/components/simulador/SimulatorCart";
import ChatWidget from "@/components/chat/ChatWidget";
import GoogleAdsConsent from "@/components/analytics/GoogleAdsConsent";
import { Inter_Tight } from 'next/font/google';
import "./globals.css";
import Header from "@/components/header/Header";
import { LanguageProvider } from "@/components/header/LanguageContext";
import Footer from '@/components/footer/Footer';
import { Analytics } from '@vercel/analytics/react';

// Chat público temporariamente oculto. Alterar para true para reativar.
const websiteChatEnabled = true;

const organizationStructuredData = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Vasto Império, Lda.",
  url: "https://vastoimperio.pt",
  logo: "https://vastoimperio.pt/favicon-google.png",
  email: ["geral@vastoimperio.pt"],
  telephone: ["+351 928 348 117"],
  areaServed: [
    { "@type": "City", name: "Viseu" },
    { "@type": "Place", name: "Benedita" },
    { "@type": "Country", name: "Portugal" },
  ],
  knowsAbout: [
    "Racks industriais para paletes",
    "Estantes metálicas",
    "Estantes de carga ligeira",
    "Estantes de picking",
    "Porta-paletes manuais e elétricos",
    "Equipamentos de armazenagem",
  ],
  contactPoint: [
    {
      "@type": "ContactPoint",
      telephone: "+351 928 348 117",
      email: "geral@vastoimperio.pt",
      contactType: "sales",
      areaServed: "Viseu",
      availableLanguage: "Portuguese",
    },
    {
      "@type": "ContactPoint",
      telephone: "+351 928 348 117",
      email: "geral@vastoimperio.pt",
      contactType: "sales",
      areaServed: "Benedita",
      availableLanguage: "Portuguese",
    },
  ],
};

const interTight = Inter_Tight({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter-tight',
})

export const metadata = {
  metadataBase: new URL("https://vastoimperio.pt"),
  title: {
    default: "Estantes Metálicas e Racks em Viseu e Portugal | Vasto Império",
    template: "%s | Vasto Império",
  },
  description:
    "Racks industriais, estantes metálicas e porta-paletes em Viseu e Benedita. Mais de 20 anos em soluções de armazenagem, com entregas em Portugal. Peça um orçamento gratuito.",
  keywords: [
    "racks Viseu",
    "prateleiras Viseu",
    "racks metálicos",
    "prateleiras metálicas",
    "armazenamento industrial",
    "equipamentos de armazém",
    "Vasto Império",
    "Viseu",
    "Portugal"
  ],
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=white-2", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Estantes Metálicas e Racks em Viseu e Portugal | Vasto Império",
    description:
      "Racks industriais, estantes metálicas e porta-paletes em Viseu e Benedita. Soluções de armazenagem para empresas, com entrega em Portugal.",
    url: "https://vastoimperio.pt",
    siteName: "Vasto Império",
    locale: "pt_PT",
    type: "website",
    images: [{ url: "/og-vasto-imperio.png", width: 1200, height: 630, alt: "Vasto Império — racks e estantes para armazenagem" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Estantes Metálicas e Racks em Viseu e Portugal | Vasto Império",
    description: "Racks industriais, estantes metálicas e soluções de armazenagem. Apoio em Viseu e Benedita, com entregas em Portugal.",
    images: ["/og-vasto-imperio.png"],
  },
}

export default function RootLayout({ children }) {
  return (
    <html lang="pt">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationStructuredData).replace(/</g, "\\u003c") }}
        />
        <meta name="color-scheme" content="only light" />
        <meta name="theme-color" content="#ffffff" />
      </head>
      <body className={`${interTight.variable} min-h-screen flex flex-col antialiased`}>
        <LanguageProvider>
          <SimulatorCartProvider>
          <PublicWebsiteOnly><Header /></PublicWebsiteOnly>
          <main className="flex-grow">
            {children}
          </main>
          <PublicWebsiteOnly><Footer /></PublicWebsiteOnly>
          {websiteChatEnabled && <PublicWebsiteOnly><ChatWidget /></PublicWebsiteOnly>}
                  </SimulatorCartProvider>
        </LanguageProvider>
        <PublicWebsiteOnly><GoogleAdsConsent /><Analytics /></PublicWebsiteOnly>
      </body>
    </html>
  );
}

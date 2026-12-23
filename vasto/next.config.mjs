/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [{ source: "/home", destination: "/", permanent: true }, ...["racks-industriais", "estante-carga-ligeira", "estantes-picking"].map(id => ({ source: `/produtos/pt/${id}`, destination: `/${id}`, permanent: true }))];
  },
  async headers() {
    return [{ source: "/proposta/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }, { key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Frame-Options", value: "DENY" }] }, { source: "/admin-push-sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/admin/" }] }, ...["/admin/:path*", "/orcamento/admin/:path*", "/simulador/admin/:path*", "/api/:path*"].map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
    }))];
  },
  images: {
    unoptimized: true,
  },
  webpack(config, { isServer }) {
    if (isServer) {
      config.resolve.alias.canvas = false;
      config.resolve.alias["./node-canvas"] = false;
    }
    return config;
  },
  // output: 'export', // NÃO usar se queres Node.js para APIs
};

export default nextConfig;

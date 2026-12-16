import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: '/promocoes-mes/view', destination: '/promocoes-do-mes/view', permanent: true }];
  },
  async headers() {
    // A pasta tem a versão no nome (PASTA em login-cena/carregar.ts), então pode ficar guardada no aparelho.
    return [{
      source: '/cena-login/:caminho*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }];
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;

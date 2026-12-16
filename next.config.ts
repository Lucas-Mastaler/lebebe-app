import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: '/promocoes-mes/view', destination: '/promocoes-do-mes/view', permanent: true }];
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;

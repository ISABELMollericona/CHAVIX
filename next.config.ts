import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La app móvil (PWA) vive en public/m y usa rutas relativas, así que se entra por el archivo.
  redirects: async () => [{ source: "/m", destination: "/m/index.html", permanent: false }],
};

export default nextConfig;

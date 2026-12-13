/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // pg (cliente PostgreSQL de la API) se usa desde node_modules, sin empaquetar
  experimental: { serverComponentsExternalPackages: ["pg"] },
};

export default nextConfig;

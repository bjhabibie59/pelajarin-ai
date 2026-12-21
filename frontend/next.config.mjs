/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Proxy same-origin: browser hanya bicara ke domain Vercel, lalu Next
    // meneruskan /api/* ke backend. Ini membuat cookie sesi httpOnly tetap
    // bekerja meski frontend (vercel.app) dan backend (railway.app) beda domain
    // (cookie SameSite=Lax tidak akan terkirim cross-site).
    // Tanpa API_PROXY_TARGET (mis. dev lokal), tidak ada rewrite.
    const target = process.env.API_PROXY_TARGET;
    if (!target) return [];
    return [{ source: '/api/:path*', destination: `${target}/api/:path*` }];
  },
};

export default nextConfig;

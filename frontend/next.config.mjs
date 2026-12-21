/** @type {import('next').NextConfig} */

/** Normalize API_PROXY_TARGET: trim, add https:// when the scheme is missing. */
function normalizeTarget(raw) {
  const value = raw.trim().replace(/\/+$/, '');
  if (!value) return '';
  if (/^https?:\/\//.test(value)) return value;
  return `https://${value}`;
}

const proxyTarget = normalizeTarget(process.env.API_PROXY_TARGET ?? '');

if (proxyTarget && !/^https?:\/\/[^/\s]+/.test(proxyTarget)) {
  throw new Error(
    `API_PROXY_TARGET tidak valid: "${process.env.API_PROXY_TARGET}". ` +
      'Gunakan URL lengkap, mis. https://edu-habibe.up.railway.app',
  );
}

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Proxy same-origin: browser hanya bicara ke domain Vercel, lalu Next
    // meneruskan /api/* ke backend. Ini membuat cookie sesi httpOnly tetap
    // bekerja meski frontend (vercel.app) dan backend (railway.app) beda domain
    // (cookie SameSite=Lax tidak akan terkirim cross-site).
    // Tanpa API_PROXY_TARGET (mis. dev lokal), tidak ada rewrite.
    if (!proxyTarget) return [];
    return [{ source: '/api/:path*', destination: `${proxyTarget}/api/:path*` }];
  },
};

export default nextConfig;

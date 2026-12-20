/** @type {import('next').NextConfig} */
const nextConfig = {
  // Frontend hanya berbicara ke API lewat fetch di browser (NEXT_PUBLIC_API_BASE_URL),
  // jadi tidak ada proxy/rewrite yang perlu dikonfigurasi di sini.
  reactStrictMode: true,
};

export default nextConfig;

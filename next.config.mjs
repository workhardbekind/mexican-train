/** @type {import('next').NextConfig} */
const nextConfig = {
  // Custom server handles the HTTP layer
  // output: "standalone", // uncomment for Docker deployments

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default nextConfig;

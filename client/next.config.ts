import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  images: {
    unoptimized: true
  },
  poweredByHeader: false,
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "**.localhost",
    "asleai-3.vercel.app",
    "quickroundai.onrender.com",
    "**.vercel.app",
    "**.run.app",
    "*.asia-southeast1.run.app",
    "ais-dev-7psttg3hor7une7xkr3vte-621274611024.asia-southeast1.run.app",
    "ais-pre-7psttg3hor7une7xkr3vte-621274611024.asia-southeast1.run.app",
    "**.aistudio.google.com",
    "**.googleusercontent.com",
    "**.web.app"
  ],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Permissions-Policy",
            value: "display-capture=*, microphone=*"
          }
        ]
      }
    ];
  }
};

export default nextConfig;

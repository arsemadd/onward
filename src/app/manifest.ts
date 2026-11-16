import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Daymark",
    short_name: "Daymark",
    description: "Make room for what matters.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f4f0",
    theme_color: "#273a5a",
    icons: [
      { src: "/daymark-192.png", sizes: "192x192", type: "image/png" },
      { src: "/daymark-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

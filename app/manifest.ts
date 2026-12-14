import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dubai Dhaba — Arabian Mandi, Ravet Pune",
    short_name: "Dubai Dhaba",
    description: "Order Arabian Mandi, grills & kunafa online or book a table at Dubai Dhaba, Ravet BRT Road, Pune.",
    start_url: "/",
    display: "standalone",
    background_color: "#04241B",
    theme_color: "#073B2C",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}

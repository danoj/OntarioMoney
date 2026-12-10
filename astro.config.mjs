import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://ontariomoney.ca",
  trailingSlash: "always",
  build: { inlineStylesheets: "always" },
  redirects: {
    "/salary-calculator-ontario/": "/salary-after-tax-ontario/",
    "/tfsa-contribution-room-calculator/": "/tfsa-room/",
    "/house-hacking-calculator-ontario/": "/house-hack-calculator/",
    "/resp-calculator/": "/kids/resp-calculator/",
    "/fhsa-calculator/": "/fhsa-room/",
    "/cpp-calculator/": "/cpp-oas-calculator/",
    "/mortgage-renewal-payment-shock/": "/mortgage-renewal-calculator/",
    "/home-equity-line-of-credit-calculator/": "/heloc-calculator/",
  },
});

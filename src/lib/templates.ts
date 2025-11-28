export const templates: Record<
  string,
  { name: string; repo: string; logo: string }
> = {
  nextjs: {
    name: "Next.js",
    repo: "https://github.com/vercel/next.js/tree/canary/examples/with-tailwindcss",
    logo: "/logos/next.svg",
  },
  vite: {
    name: "React Vite",
    repo: "https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts",
    logo: "/logos/vite.svg",
  },
  expo: {
    name: "Expo",
    repo: "https://github.com/expo/expo/tree/main/templates/expo-template-default",
    logo: "/logos/expo.svg",
  },
};

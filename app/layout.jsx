export const metadata = {
  title: "SCP Content Engine",
  description: "AI-powered content drafting — Made exclusively for Singh Capital Partners",
  icons: { icon: "/logo.png" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}

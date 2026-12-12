import "./globals.css";
import { ThemeProvider } from "./ThemeProvider";
import { AuthProvider } from "../lib/AuthProvider";

export const metadata = {
  title: "AI Social Media Publisher",
  description: "AI-powered Telegram and Facebook content management system",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
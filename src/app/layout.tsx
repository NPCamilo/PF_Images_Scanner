import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Project Image Scanner — Estudio Abierto de Imagen, Audio y Bits',
  description:
    'Estudio web gratuito Client-Side con Python WebAssembly para escanear, comprimir, modular y analizar señales de imagen, audio y tramas de bits en tiempo real.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`dark ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-[#ff5500]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}

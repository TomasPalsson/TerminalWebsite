import type { Metadata } from 'next'
import { Providers } from './providers'
import { LayoutWrapper } from './layout-wrapper'
import { DatadogInit } from './datadog-init'
import './globals.css'

export const metadata: Metadata = {
  title: 'Tómas Ari Pálsson',
  description: 'Interactive terminal-themed portfolio with LLM-powered tools and 3D experiences',
  icons: {
    icon: '/icon.png',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        {/* A link, not a CSS @import: the production build drops the import and the fonts never load */}
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,100..800;1,100..800&family=Winky+Sans:ital,wght@0,300..900;1,300..900&display=swap" />
      </head>
      <body className="bg-neutral-950 h-full">
        <DatadogInit />
        <Providers>
          <LayoutWrapper>{children}</LayoutWrapper>
        </Providers>
      </body>
    </html>
  )
}

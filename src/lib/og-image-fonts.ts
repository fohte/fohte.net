import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const resolvePackageFile = (pkg: string, file: string) =>
  require.resolve(`${pkg}/files/${file}`)

export const loadOgImageFonts = async () => {
  const [mono400, mono700, jp400, jp700, jpSpace700] = await Promise.all([
    readFile(
      resolvePackageFile(
        '@fontsource/ibm-plex-mono',
        'ibm-plex-mono-latin-400-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/ibm-plex-mono',
        'ibm-plex-mono-latin-700-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/noto-sans-jp',
        'noto-sans-jp-japanese-400-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/noto-sans-jp',
        'noto-sans-jp-japanese-700-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/noto-sans-jp',
        'noto-sans-jp-cyrillic-700-normal.woff',
      ),
    ),
  ])

  return [
    {
      name: 'IBM Plex Mono',
      data: mono400,
      weight: 400 as const,
      style: 'normal' as const,
    },
    {
      name: 'IBM Plex Mono',
      data: mono700,
      weight: 700 as const,
      style: 'normal' as const,
    },
    {
      name: 'Noto Sans JP',
      data: jp400,
      weight: 400 as const,
      style: 'normal' as const,
    },
    {
      name: 'Noto Sans JP',
      data: jp700,
      weight: 700 as const,
      style: 'normal' as const,
    },
    {
      name: 'Noto Sans JP Space',
      data: jpSpace700,
      weight: 700 as const,
      style: 'normal' as const,
    },
  ]
}

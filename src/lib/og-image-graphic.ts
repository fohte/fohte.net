import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename, isAbsolute, resolve, win32 } from 'node:path'

import { errAsync, ResultAsync } from 'neverthrow'

const graphicDirectory = resolve(process.cwd(), 'src/assets/og-graphics')

export type OgImageGraphic = {
  buffer: Buffer
  hash: string
}

export class OgImageGraphicError extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause })
    this.name = new.target.name
  }
}

const hasDirectory = (filename: string) =>
  filename !== basename(filename) ||
  filename !== win32.basename(filename) ||
  isAbsolute(filename) ||
  win32.isAbsolute(filename) ||
  win32.parse(filename).root !== ''

export const loadOgImageGraphic = (
  postId: string,
  filename: string,
  directory = graphicDirectory,
): ResultAsync<OgImageGraphic, OgImageGraphicError> => {
  if (
    filename.length === 0 ||
    filename === '.' ||
    filename === '..' ||
    hasDirectory(filename)
  ) {
    return errAsync(
      new OgImageGraphicError(
        `OG graphic for post "${postId}" has invalid filename "${filename}".`,
        undefined,
      ),
    )
  }

  return ResultAsync.fromPromise(
    readFile(resolve(directory, filename)),
    (cause) =>
      new OgImageGraphicError(
        `Unable to read OG graphic "${filename}" for post "${postId}".`,
        cause,
      ),
  ).map((buffer) => ({
    buffer,
    hash: createHash('sha256').update(buffer).digest('hex'),
  }))
}

export const getOgImageGraphicUrl = (
  postId: string,
  filename: string,
  directory?: string,
): ResultAsync<string, Error> =>
  loadOgImageGraphic(postId, filename, directory).map(
    ({ hash }) => `/og/${postId}.png?v=${hash}`,
  )

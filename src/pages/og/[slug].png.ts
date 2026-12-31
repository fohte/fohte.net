import type { APIRoute, InferGetStaticPropsType } from 'astro'
import { getCollection } from 'astro:content'

import { failOgImageBuild, renderOgImage } from '#lib/og-image'

export const getStaticPaths = async () => {
  const posts = await getCollection('posts')
  return posts.map((post) => ({
    params: { slug: post.id },
    props: { post },
  }))
}

type Props = InferGetStaticPropsType<typeof getStaticPaths>

export const GET: APIRoute<Props> = async ({ props }) => {
  const { post } = props
  const { png } = await renderOgImage(post).match(
    (result) => result,
    failOgImageBuild,
  )

  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
    },
  })
}

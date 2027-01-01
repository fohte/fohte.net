import type { InferGetStaticPropsType } from 'astro'
import { getCollection, render } from 'astro:content'

import { createSectionViewEntries } from '#lib/section-view-ids'

export const getStaticPaths = async () => {
  const posts = await getCollection('posts')
  return posts.map((post) => ({
    params: { slug: post.id },
    props: { post },
  }))
}

type Props = InferGetStaticPropsType<typeof getStaticPaths>

export const GET = async ({ props }: { props: Props }) => {
  const { headings } = await render(props.post)
  return Response.json(createSectionViewEntries(headings))
}

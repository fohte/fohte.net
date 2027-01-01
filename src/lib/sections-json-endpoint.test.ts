import { describe, expect, it, vi } from 'vitest'

// The test lives outside src/pages because Astro would build it as a route.
import { GET, getStaticPaths } from '#pages/blog/posts/[slug].sections.json.ts'

vi.mock('astro:content', () => {
  const posts = [
    {
      id: '2030-07-11-example-post',
      headings: [
        { slug: 'はじめに', depth: 2, text: 'はじめに' },
        { slug: 'footnote-label', depth: 2, text: 'Footnotes' },
      ],
    },
    { id: '2030-07-12-no-headings', headings: [] },
  ]
  return {
    getCollection: () => Promise.resolve(posts),
    render: (post: (typeof posts)[number]) =>
      Promise.resolve({ headings: post.headings }),
  }
})

describe('/blog/posts/[slug].sections.json', () => {
  it('serves the section list of every post', async () => {
    const paths = await getStaticPaths()
    const files = await Promise.all(
      paths.map(async ({ params, props }) => {
        const response = await GET({ props })
        return { slug: params.slug, body: (await response.json()) as unknown }
      }),
    )

    expect(files).toEqual([
      {
        slug: '2030-07-11-example-post',
        body: [
          {
            headingId: 'はじめに',
            sectionId: 'はじめに',
            depth: 2,
            text: 'はじめに',
          },
        ],
      },
      { slug: '2030-07-12-no-headings', body: [] },
    ])
  })
})

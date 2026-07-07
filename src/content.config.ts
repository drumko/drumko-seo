import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'

const rute = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/rute' }),
  schema: z.object({
    title: z.string(),
    description: z.string(), // meta description, 140-160 karaktera
    from: z.string(),
    to: z.string(),
    country: z.string(), // zemlja destinacije — za grupisanje na /rute indeksu
    distance_km: z.number(),
    duration_min: z.number(), // realno vreme vožnje bez pauza
    tolls_eur: z.number(),
    fuel_estimate_eur: z.number(), // prosečan porodični dizel, 6.5 l/100km
    border_crossings: z.array(z.string()),
    stops: z
      .array(
        z.object({
          name: z.string(),
          km: z.number(),
          why: z.string(),
        })
      )
      .min(3)
      .max(5),
    faq: z
      .array(
        z.object({
          q: z.string(),
          a: z.string(),
        })
      )
      .min(4)
      .max(6),
    lang: z.enum(['sr', 'en']),
    hreflang_pair: z.string().optional(), // slug en/sr verzije ako postoji
    updated: z.coerce.date(),
  }),
})

export const collections = { rute }

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { requirementSchema } from './content/config';

export const collections = {
  requirements: defineCollection({
    loader: glob({ pattern: '**/*.json', base: './src/content/requirements' }),
    schema: requirementSchema,
  }),
};

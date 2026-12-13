// ORCA-ORIGIN: `botCategories` no ui.set. Só limita a forma; quem lê normaliza (`normalizeBotCategories`).
import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  BOT_CATEGORIES_MAX,
  BOT_CATEGORY_ASSIGNMENTS_MAX,
  BOT_CATEGORY_NAME_MAX
} from './bot-categories'

const Id = () => z.string().min(1).max(128)

export const BotCategoriesParam = lazyZodSchema(() =>
  z
    .object({
      categories: z
        .array(
          z
            .object({
              id: Id(),
              name: z.string().min(1).max(BOT_CATEGORY_NAME_MAX),
              projectId: Id().optional(),
              // Legado: categorias salvas antes do vínculo por projeto.
              repoId: Id().optional(),
              collapsed: z.boolean().optional()
            })
            .strict()
        )
        .max(BOT_CATEGORIES_MAX),
      assignments: z
        .record(z.string().min(1).max(400), Id())
        .refine((value) => Object.keys(value).length <= BOT_CATEGORY_ASSIGNMENTS_MAX)
    })
    .strict()
)

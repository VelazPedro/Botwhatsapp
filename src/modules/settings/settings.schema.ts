import { z } from 'zod';

export const featureKeys = ['reminders', 'decision-bridge', 'custom-commands'] as const;
export const featureKeySchema = z.enum(featureKeys);
export type FeatureKey = z.infer<typeof featureKeySchema>;

export const settingKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9][a-z0-9._-]*$/, 'La clave usa minusculas, numeros, punto, guion y guion bajo');

export const settingValueSchema = z.unknown();

export const upsertSettingSchema = z.object({
  key: settingKeySchema,
  value: settingValueSchema,
});

export const toggleFeatureSchema = z.object({
  feature: featureKeySchema,
  enabled: z.boolean(),
});

/** El trigger se guarda sin prefijo: "clima", no "/clima". */
export const customCommandSchema = z.object({
  // La barra se saca antes de validar: el usuario suele escribir "/clima".
  trigger: z
    .string()
    .trim()
    .toLowerCase()
    .transform((value) => value.replace(/^\/+/, ''))
    .pipe(
      z
        .string()
        .min(1)
        .max(40)
        .regex(/^[a-z0-9][a-z0-9_-]*$/, 'El comando usa minusculas, numeros, guion y guion bajo'),
    ),
  response: z.string().trim().min(1, 'La respuesta no puede estar vacia').max(4000),
  description: z.string().trim().max(300).optional(),
  enabled: z.boolean().default(true),
});

export const updateCustomCommandSchema = customCommandSchema.partial();

export const customOptionSchema = z.object({
  name: z.string().trim().min(1).max(120),
  /** Lo que el usuario escribio en lenguaje natural. Se guarda tal cual. */
  descriptionRaw: z.string().trim().min(1, 'Describi que queres que haga').max(4000),
  /** Version estructurada de esa descripcion. La arma el asistente de IA o el usuario. */
  spec: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(false),
});

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

export type CustomCommandInput = z.infer<typeof customCommandSchema>;
export type UpdateCustomCommandInput = z.infer<typeof updateCustomCommandSchema>;
export type CustomOptionInput = z.infer<typeof customOptionSchema>;

import { z } from 'zod';

export const decisionStatusSchema = z.enum([
  'pending',
  'sent',
  'answered',
  'expired',
  'cancelled',
]);

export const createDecisionSchema = z.object({
  /** Quien pregunta: "claude-code", "deploy-script", lo que sea. */
  source: z.string().trim().min(1).max(120),
  question: z.string().trim().min(1, 'La pregunta no puede estar vacia').max(2000),
  context: z.string().trim().max(4000).optional(),
  options: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  timeoutMinutes: z.number().int().min(1).max(60 * 24 * 7).optional(),
});

export const decisionAnswerSchema = z.object({
  id: z.string().uuid(),
  answer: z.string().trim().min(1, 'La respuesta no puede estar vacia').max(2000),
  answeredBy: z.string().trim().min(1).max(120),
});

/** Forma del archivo que queda en data/decision-outputs para quien pregunto. */
export const decisionOutputSchema = z.object({
  id: z.string(),
  source: z.string(),
  question: z.string(),
  status: decisionStatusSchema,
  answer: z.string().nullable(),
  answeredBy: z.string().nullable(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});

export type CreateDecisionInput = z.infer<typeof createDecisionSchema>;
export type DecisionStatus = z.infer<typeof decisionStatusSchema>;
export type DecisionOutput = z.infer<typeof decisionOutputSchema>;

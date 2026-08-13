import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { DecisionOutput } from './decision.schema.js';

export type DecisionOutputWriter = {
  /** Escribe el resultado y devuelve la ruta local del archivo. */
  write: (output: DecisionOutput) => string;
};

/**
 * El output es un JSON por pregunta en una carpeta local. Es el canal para
 * procesos que no quieren hablar SQLite: leen el archivo y listo.
 */
export function createDecisionOutputWriter(directory: string): DecisionOutputWriter {
  return {
    write(output) {
      mkdirSync(directory, { recursive: true });
      const filePath = path.join(directory, `${output.id}.json`);
      writeFileSync(filePath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
      return filePath;
    },
  };
}

/** Mensaje entrante ya normalizado. La capa Baileys no cruza esta frontera. */
export type IncomingMessage = {
  senderJid: string;
  chatJid: string;
  text: string;
  fromMe: boolean;
  timestamp: Date;
  messageId: string;
};

export type MessageSender = {
  sendText: (jid: string, text: string) => Promise<void>;
};

export type CommandContext = {
  senderJid: string;
  chatJid: string;
  /** Texto completo del mensaje, sin el prefijo ni el nombre del comando. */
  argsText: string;
  args: string[];
  reply: (text: string) => Promise<void>;
};

export type CommandHandler = (context: CommandContext) => Promise<string | void>;

export type CommandDefinition = {
  /** Nombre canonico, sin prefijo. */
  name: string;
  aliases?: string[];
  summary: string;
  usage: string;
  /** Funcionalidad a la que pertenece; si el panel la apaga, el comando no corre. */
  feature?: string;
  hidden?: boolean;
  handler: CommandHandler;
};

export type ParsedCommand = {
  name: string;
  argsText: string;
  args: string[];
};

export type RouterOutcome =
  | { kind: 'ignored'; reason: 'not-allowed' | 'empty' | 'from-me' }
  | { kind: 'plain-text'; text: string }
  | { kind: 'unknown-command'; name: string }
  | { kind: 'feature-disabled'; command: string; feature: string }
  | { kind: 'handled'; command: string }
  | { kind: 'failed'; command: string; error: unknown };

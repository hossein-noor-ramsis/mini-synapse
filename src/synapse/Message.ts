import { randomUUID } from "node:crypto";

export type MessageHeaders = Record<string, string>;
export type MessageProperties = Record<string, unknown>;

export interface MessageFault {
  code: string;
  reason: string;
  detail?: unknown;
}

/**
 * Message — equivalent to Apache Synapse's message context.
 * Carries payload, headers, properties, and optional fault info
 * as it flows through mediators, sequences, and endpoints.
 */
export class Message {
  readonly id: string;
  payload: unknown;
  headers: MessageHeaders;
  properties: MessageProperties;
  fault?: MessageFault;

  constructor(init: {
    payload?: unknown;
    headers?: MessageHeaders;
    properties?: MessageProperties;
    id?: string;
  } = {}) {
    this.id = init.id ?? randomUUID();
    this.payload = init.payload ?? null;
    this.headers = { ...(init.headers ?? {}) };
    this.properties = { ...(init.properties ?? {}) };
  }

  clone(): Message {
    const copy = new Message({
      id: this.id,
      payload: structuredClone(this.payload),
      headers: { ...this.headers },
      properties: { ...this.properties },
    });
    if (this.fault) {
      copy.fault = { ...this.fault };
    }
    return copy;
  }

  setProperty(key: string, value: unknown): this {
    this.properties[key] = value;
    return this;
  }

  getProperty<T = unknown>(key: string): T | undefined {
    return this.properties[key] as T | undefined;
  }

  setHeader(key: string, value: string): this {
    this.headers[key] = value;
    return this;
  }

  setFault(code: string, reason: string, detail?: unknown): this {
    this.fault = { code, reason, detail };
    return this;
  }

  hasFault(): boolean {
    return this.fault !== undefined;
  }
}

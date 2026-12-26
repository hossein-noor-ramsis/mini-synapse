import type { Message } from "./Message.js";

/**
 * Mediator — building block that transforms or inspects a Message.
 * Inspired by Apache Synapse mediators (Log, Filter, Property, Send, ...).
 */
export interface Mediator {
  readonly name: string;
  mediate(message: Message): Promise<Message> | Message;
}

export class LogMediator implements Mediator {
  readonly name: string;

  constructor(
    name = "LogMediator",
    private readonly label = "message",
  ) {
    this.name = name;
  }

  mediate(message: Message): Message {
    console.log(`[Mediator:${this.name}] ${this.label}`, {
      id: message.id,
      headers: message.headers,
      properties: message.properties,
      payload: message.payload,
      fault: message.fault,
    });
    return message;
  }
}

export class PropertyMediator implements Mediator {
  readonly name = "PropertyMediator";

  constructor(
    private readonly key: string,
    private readonly value: unknown,
  ) {}

  mediate(message: Message): Message {
    message.setProperty(this.key, this.value);
    return message;
  }
}

export class TransformMediator implements Mediator {
  readonly name = "TransformMediator";

  constructor(
    private readonly transform: (message: Message) => Message | Promise<Message>,
  ) {}

  mediate(message: Message): Promise<Message> | Message {
    return this.transform(message);
  }
}

export class FaultMediator implements Mediator {
  readonly name = "FaultMediator";

  mediate(message: Message): Message {
    if (!message.hasFault()) {
      message.setFault("UNKNOWN", "Unhandled fault in sequence");
    }
    console.error(`[Mediator:Fault]`, message.fault);
    return message;
  }
}

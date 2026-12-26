import type { Mediator } from "./Mediator.js";
import type { Message } from "./Message.js";
import { Logger } from "./Logger.js";

/**
 * Sequence — ordered chain of mediators (Apache Synapse in/out sequences).
 */
export class Sequence {
  private readonly mediators: Mediator[] = [];
  private readonly logger: Logger;

  constructor(readonly name: string) {
    this.logger = new Logger(`Sequence:${name}`);
  }

  addMediator(mediator: Mediator): this {
    this.mediators.push(mediator);
    return this;
  }

  async execute(message: Message): Promise<Message> {
    this.logger.info(`start (${this.mediators.length} mediators)`);
    let current = message;

    for (const mediator of this.mediators) {
      if (current.hasFault()) {
        this.logger.warn(`stopped early due to fault at ${mediator.name}`);
        break;
      }

      try {
        this.logger.debug(`invoke ${mediator.name}`);
        current = await mediator.mediate(current);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.error(`mediator ${mediator.name} failed`, reason);
        current.setFault("MEDIATOR_ERROR", reason, { mediator: mediator.name });
        break;
      }
    }

    this.logger.info(`done`, {
      messageId: current.id,
      hasFault: current.hasFault(),
    });
    return current;
  }
}

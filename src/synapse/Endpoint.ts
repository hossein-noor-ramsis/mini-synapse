import type { Message } from "./Message.js";
import { Logger } from "./Logger.js";

export type EndpointHandler = (message: Message) => Promise<Message> | Message;

/**
 * Endpoint — destination for a message (HTTP URL, local handler, MCP tool, ...).
 */
export class Endpoint {
  private readonly logger: Logger;

  constructor(
    readonly name: string,
    readonly address: string,
    private readonly handler: EndpointHandler,
  ) {
    this.logger = new Logger(`Endpoint:${name}`);
  }

  async send(message: Message): Promise<Message> {
    this.logger.info(`send -> ${this.address}`, { messageId: message.id });
    try {
      const response = await this.handler(message);
      this.logger.info(`response received`, {
        messageId: response.id,
        hasFault: response.hasFault(),
      });
      return response;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`unavailable: ${reason}`);
      message.setFault("ENDPOINT_UNAVAILABLE", reason, {
        endpoint: this.name,
        address: this.address,
      });
      return message;
    }
  }
}

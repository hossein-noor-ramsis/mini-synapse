import express, { type Express, type Request, type Response } from "express";
import type { Server } from "node:http";
import { Endpoint } from "./Endpoint.js";
import { Logger } from "./Logger.js";
import { Message } from "./Message.js";
import { Router } from "./Router.js";
import { Sequence } from "./Sequence.js";

export interface ProxyService {
  name: string;
  path: string;
  inSequence?: string;
  endpoint?: string;
  outSequence?: string;
}

/**
 * SynapseEngine — lightweight ESB core inspired by Apache Synapse.
 * Owns sequences, endpoints, router, and optional HTTP proxy services.
 */
export class SynapseEngine {
  private readonly sequences = new Map<string, Sequence>();
  private readonly endpoints = new Map<string, Endpoint>();
  private readonly proxies = new Map<string, ProxyService>();
  private readonly router = new Router();
  private readonly logger = new Logger("SynapseEngine");
  private app?: Express;
  private server?: Server;

  registerSequence(sequence: Sequence): this {
    this.sequences.set(sequence.name, sequence);
    this.logger.info(`sequence registered: ${sequence.name}`);
    return this;
  }

  registerEndpoint(endpoint: Endpoint): this {
    this.endpoints.set(endpoint.name, endpoint);
    this.logger.info(`endpoint registered: ${endpoint.name}`);
    return this;
  }

  registerProxy(proxy: ProxyService): this {
    this.proxies.set(proxy.name, proxy);
    this.logger.info(`proxy registered: ${proxy.name} @ ${proxy.path}`);
    return this;
  }

  getRouter(): Router {
    return this.router;
  }

  getSequence(name: string): Sequence | undefined {
    return this.sequences.get(name);
  }

  getEndpoint(name: string): Endpoint | undefined {
    return this.endpoints.get(name);
  }

  /**
   * Receive → route → process → send (main ESB pipeline).
   */
  async process(message: Message): Promise<Message> {
    this.logger.info(`receive message ${message.id}`, {
      action: message.getProperty("action"),
      from: message.headers["X-From"],
      to: message.headers["X-To"],
    });

    try {
      const resolution = this.router.resolve(message);
      message.setProperty("route", resolution.routeName);

      let result = message;

      if (resolution.kind === "sequence") {
        const sequence = this.sequences.get(resolution.target);
        if (!sequence) {
          throw new Error(`Sequence not found: ${resolution.target}`);
        }
        result = await sequence.execute(result);

        // After sequence, optionally send to an endpoint named in properties
        const endpointName = result.getProperty<string>("endpoint");
        if (endpointName && !result.hasFault()) {
          result = await this.sendToEndpoint(endpointName, result);
        }
      } else {
        result = await this.sendToEndpoint(resolution.target, result);
      }

      this.logger.info(`process complete`, {
        messageId: result.id,
        hasFault: result.hasFault(),
        fault: result.fault,
      });
      return result;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`process failed: ${reason}`);
      message.setFault("ENGINE_ERROR", reason);
      return message;
    }
  }

  async sendToEndpoint(name: string, message: Message): Promise<Message> {
    const endpoint = this.endpoints.get(name);
    if (!endpoint) {
      message.setFault("ENDPOINT_NOT_FOUND", `Endpoint not found: ${name}`);
      return message;
    }
    return endpoint.send(message);
  }

  /**
   * Start Express-based proxy services (HTTP entry points).
   */
  async startHttp(port = 3100): Promise<void> {
    this.app = express();
    this.app.use(express.json());

    this.app.get("/health", (_req, res) => {
      res.json({ status: "ok", engine: "mini-synapse" });
    });

    for (const proxy of this.proxies.values()) {
      this.app.post(proxy.path, async (req: Request, res: Response) => {
        const message = new Message({
          payload: req.body,
          headers: {
            "X-Proxy": proxy.name,
            "Content-Type": "application/json",
          },
          properties: {
            action: req.body?.action ?? proxy.name,
          },
        });

        try {
          let current = message;

          if (proxy.inSequence) {
            const seq = this.sequences.get(proxy.inSequence);
            if (!seq) {
              res.status(500).json({ error: `inSequence missing: ${proxy.inSequence}` });
              return;
            }
            current = await seq.execute(current);
          }

          if (proxy.endpoint && !current.hasFault()) {
            current = await this.sendToEndpoint(proxy.endpoint, current);
          }

          if (proxy.outSequence && !current.hasFault()) {
            const seq = this.sequences.get(proxy.outSequence);
            if (seq) {
              current = await seq.execute(current);
            }
          }

          if (current.hasFault()) {
            res.status(502).json({ fault: current.fault, messageId: current.id });
            return;
          }

          res.json({ messageId: current.id, payload: current.payload });
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          res.status(500).json({ error: reason });
        }
      });
    }

    await new Promise<void>((resolve) => {
      this.server = this.app!.listen(port, () => {
        this.logger.info(`HTTP proxy listening on :${port}`);
        resolve();
      });
    });
  }

  async stopHttp(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) => {
      this.server!.close((err) => (err ? reject(err) : resolve()));
    });
    this.server = undefined;
    this.logger.info("HTTP proxy stopped");
  }
}

import type { Message } from "./Message.js";
import { Logger } from "./Logger.js";

export type RouteMatcher = (message: Message) => boolean;

export interface Route {
  name: string;
  match: RouteMatcher;
  target: string; // sequence name or endpoint name
  kind: "sequence" | "endpoint";
}

/**
 * Router — selects the next sequence/endpoint based on message content.
 */
export class Router {
  private readonly routes: Route[] = [];
  private readonly logger = new Logger("Router");
  private defaultTarget?: { target: string; kind: "sequence" | "endpoint" };

  addRoute(route: Route): this {
    this.routes.push(route);
    return this;
  }

  setDefault(target: string, kind: "sequence" | "endpoint" = "sequence"): this {
    this.defaultTarget = { target, kind };
    return this;
  }

  resolve(message: Message): { target: string; kind: "sequence" | "endpoint"; routeName: string } {
    for (const route of this.routes) {
      if (route.match(message)) {
        this.logger.info(`matched route "${route.name}" -> ${route.kind}:${route.target}`);
        return {
          target: route.target,
          kind: route.kind,
          routeName: route.name,
        };
      }
    }

    if (this.defaultTarget) {
      this.logger.info(`using default -> ${this.defaultTarget.kind}:${this.defaultTarget.target}`);
      return {
        ...this.defaultTarget,
        routeName: "default",
      };
    }

    throw new Error(`No route matched for message ${message.id}`);
  }
}

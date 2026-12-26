import { describe, expect, it } from "vitest";
import { Message } from "../src/synapse/Message.js";
import { LogMediator, PropertyMediator, TransformMediator } from "../src/synapse/Mediator.js";
import { Sequence } from "../src/synapse/Sequence.js";
import { Endpoint } from "../src/synapse/Endpoint.js";
import { Router } from "../src/synapse/Router.js";
import { SynapseEngine } from "../src/synapse/SynapseEngine.js";

describe("Mini Synapse core", () => {
  it("Message holds payload, headers, properties and fault", () => {
    const msg = new Message({ payload: { a: 1 }, headers: { "X-From": "test" } });
    msg.setProperty("action", "ping");
    expect(msg.payload).toEqual({ a: 1 });
    expect(msg.headers["X-From"]).toBe("test");
    expect(msg.getProperty("action")).toBe("ping");
    msg.setFault("E1", "boom");
    expect(msg.hasFault()).toBe(true);
  });

  it("Sequence runs mediators in order", async () => {
    const seq = new Sequence("demo")
      .addMediator(new PropertyMediator("step", 1))
      .addMediator(
        new TransformMediator((m) => {
          m.setProperty("step", 2);
          return m;
        }),
      )
      .addMediator(new LogMediator("log", "demo"));

    const result = await seq.execute(new Message({ payload: "hi" }));
    expect(result.getProperty("step")).toBe(2);
    expect(result.hasFault()).toBe(false);
  });

  it("Endpoint send returns handler result and marks unavailable faults", async () => {
    const ok = new Endpoint("ok", "local://ok", (m) => {
      m.payload = "done";
      return m;
    });
    const out = await ok.send(new Message());
    expect(out.payload).toBe("done");

    const bad = new Endpoint("bad", "local://bad", () => {
      throw new Error("down");
    });
    const faulted = await bad.send(new Message());
    expect(faulted.hasFault()).toBe(true);
    expect(faulted.fault?.code).toBe("ENDPOINT_UNAVAILABLE");
  });

  it("Router matches routes and falls back to default", () => {
    const router = new Router()
      .addRoute({
        name: "inv",
        kind: "sequence",
        target: "to-inventory",
        match: (m) => m.getProperty("action") === "check_stock",
      })
      .setDefault("fault", "sequence");

    const hit = router.resolve(new Message({ properties: { action: "check_stock" } }));
    expect(hit.target).toBe("to-inventory");

    const fallback = router.resolve(new Message({ properties: { action: "other" } }));
    expect(fallback.target).toBe("fault");
  });

  it("SynapseEngine processes receive → route → sequence → endpoint", async () => {
    const engine = new SynapseEngine();
    engine.registerSequence(
      new Sequence("pipe")
        .addMediator(new PropertyMediator("endpoint", "echo"))
        .addMediator(new LogMediator()),
    );
    engine.registerEndpoint(
      new Endpoint("echo", "local://echo", (m) => {
        m.payload = { echoed: m.payload };
        return m;
      }),
    );
    engine.getRouter().addRoute({
      name: "all",
      kind: "sequence",
      target: "pipe",
      match: () => true,
    });

    const result = await engine.process(new Message({ payload: "ping" }));
    expect(result.payload).toEqual({ echoed: "ping" });
    expect(result.getProperty("route")).toBe("all");
  });
});

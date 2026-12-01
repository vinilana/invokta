import { fileURLToPath } from "node:url";

import { createEngine, defineCapability } from "@invokta/core";
import { z } from "zod";
import { loadMcpSkills, serveMcpStdio } from "../../dist/index.js";

const engine = createEngine({
  name: "stdio-skills-engine",
  version: "0.1.0",
  capabilities: {
    "orders.refund": defineCapability({
      description: "Refunds an order.",
      input: z.object({ orderId: z.string() }),
      output: z.object({ refunded: z.boolean() }),
      access: "public",
      async run() {
        return { refunded: true };
      },
    }),
  },
});

const skills = await loadMcpSkills(
  fileURLToPath(new URL("./skills/", import.meta.url)),
  { strict: true },
);
await serveMcpStdio(engine, { skills });

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

export function parseArgs(argv: string[]) {
  let port = 3333;
  let dbPath = process.env.APPDATA
    ? join(process.env.APPDATA, "lunor", "lunor.db")
    : join(homedir(), ".config", "lunor", "lunor.db");
  let open = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port") port = Number(argv[++i]);
    else if (argv[i] === "--db") dbPath = argv[++i]!;
    else if (argv[i] === "--no-open") open = false;
  }
  return { port, dbPath, open };
}

async function main() {
  const { buildApp } = await import("./app.js");
  const opts = parseArgs(process.argv.slice(2));
  const app = buildApp({ dbPath: opts.dbPath });

  const webDist = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "dist");
  if (existsSync(webDist)) {
    const fastifyStatic = (await import("@fastify/static")).default;
    app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/"))
        return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Route not found" } });
      return reply.sendFile("index.html");
    });
  }

  await app.listen({ port: opts.port, host: "127.0.0.1" });
  const url = `http://localhost:${opts.port}`;
  console.log(`Lunor running at ${url}`);
  if (opts.open) (await import("open")).default(url).catch(() => {});
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) main();

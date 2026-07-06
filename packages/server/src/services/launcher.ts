import { execa } from "execa";

export class LaunchError extends Error {
  constructor(
    public code: "BAD_TEMPLATE" | "SPAWN_FAILED",
    message: string,
    public hint?: string,
  ) {
    super(message);
  }
}

export function parseTemplate(template: string, path: string) {
  const tokens: string[] = [];
  let current = "";
  let inQuotes = false;

  for (const char of template) {
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && /\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    current += char;
  }

  if (current) {
    tokens.push(current);
  }

  if (tokens.length === 0) {
    throw new LaunchError("BAD_TEMPLATE", "Command template is empty");
  }

  const substituted = tokens.map((token) => token.replaceAll("{path}", path));
  const [cmd, ...args] = substituted;
  if (!cmd) {
    throw new LaunchError("BAD_TEMPLATE", "Command template is empty");
  }
  return { cmd, args };
}

export async function launch(template: string, path: string): Promise<void> {
  const { cmd, args } = parseTemplate(template, path);

  try {
    const child = execa(cmd, args, { detached: true, stdio: "ignore" });
    child.unref();

    await new Promise<void>((resolve, reject) => {
      child.once("spawn", () => resolve());
      child.once("error", (error) => reject(error));
    });
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    const message =
      err.code === "ENOENT" ? `Command not found: ${cmd}` : err.message;
    throw new LaunchError(
      "SPAWN_FAILED",
      message,
      `Check the command template in Settings (current: ${template})`,
    );
  }
}

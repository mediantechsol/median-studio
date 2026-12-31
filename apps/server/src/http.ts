import type { IncomingMessage, ServerResponse } from "node:http";

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: Record<string, string>;
  query: URLSearchParams;
  body: <T>() => Promise<T>;
  raw: () => Promise<Buffer>;
  send: (status: number, payload: unknown) => void;
  sendText: (status: number, text: string, type?: string) => void;
}

export type Handler = (ctx: Ctx) => Promise<void> | void;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

const route = (method: string, pathname: string, handler: Handler): Route => {
  const keys: string[] = [];
  const pattern = new RegExp(
    `^${pathname.replace(/:[a-zA-Z]+/g, (match) => {
      keys.push(match.slice(1));
      return "([^/]+)";
    })}$`,
  );
  return { method, pattern, keys, handler };
};

export class Router {
  private readonly routes: Route[] = [];

  get(pathname: string, handler: Handler): this {
    this.routes.push(route("GET", pathname, handler));
    return this;
  }

  post(pathname: string, handler: Handler): this {
    this.routes.push(route("POST", pathname, handler));
    return this;
  }

  put(pathname: string, handler: Handler): this {
    this.routes.push(route("PUT", pathname, handler));
    return this;
  }

  patch(pathname: string, handler: Handler): this {
    this.routes.push(route("PATCH", pathname, handler));
    return this;
  }

  delete(pathname: string, handler: Handler): this {
    this.routes.push(route("DELETE", pathname, handler));
    return this;
  }

  match(method: string, pathname: string): { handler: Handler; params: Record<string, string> } | null {
    for (const candidate of this.routes) {
      if (candidate.method !== method) continue;
      const found = candidate.pattern.exec(pathname);
      if (!found) continue;
      const params: Record<string, string> = {};
      candidate.keys.forEach((key, index) => {
        params[key] = decodeURIComponent(found[index + 1] ?? "");
      });
      return { handler: candidate.handler, params };
    }
    return null;
  }
}

export function createCtx(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  params: Record<string, string>,
  preBody?: Buffer,
): Ctx {
  const raw = async (): Promise<Buffer> => {
    if (preBody) return preBody;
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      const buffer = chunk as Buffer;
      size += buffer.length;
      chunks.push(buffer);
    }
    if (size === 0) return Buffer.alloc(0);
    return Buffer.concat(chunks);
  };

  return {
    req,
    res,
    url,
    params,
    query: url.searchParams,
    body: async <T>() => {
      const buffer = await raw();
      if (buffer.length === 0) return {} as T;
      return JSON.parse(buffer.toString("utf8")) as T;
    },
    raw,
    send: (status, payload) => {
      const text = JSON.stringify(payload);
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(text);
    },
    sendText: (status, text, type = "text/plain; charset=utf-8") => {
      res.writeHead(status, { "content-type": type });
      res.end(text);
    },
  };
}

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}

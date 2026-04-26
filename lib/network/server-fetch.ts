import { execFileSync } from "node:child_process";
import { ProxyAgent, fetch as undiciFetch } from "undici";
import { describeError, logger } from "@/lib/logging/logger";

type ProxyEnv = Record<string, string | undefined>;

interface SystemProxyConfig {
  httpProxy?: string;
  httpsProxy?: string;
  noProxy?: string;
}

type SystemProxyProvider = () => SystemProxyConfig | null;

let cachedSystemProxyConfig: SystemProxyConfig | null | undefined;

export function getProxyUrlForTarget(
  targetUrl: string,
  env: ProxyEnv = process.env,
  systemProxyProvider: SystemProxyProvider = getSystemProxyConfig,
): string | null {
  const url = new URL(targetUrl);
  const systemProxy = systemProxyProvider();
  const noProxy = env.APP_NO_PROXY ?? env.NO_PROXY ?? env.no_proxy ?? systemProxy?.noProxy;

  if (isNoProxyHost(url.hostname, noProxy)) {
    return null;
  }

  if (url.protocol === "https:") {
    return (
      env.APP_HTTPS_PROXY ??
      env.HTTPS_PROXY ??
      env.https_proxy ??
      env.APP_ALL_PROXY ??
      env.ALL_PROXY ??
      env.all_proxy ??
      systemProxy?.httpsProxy ??
      systemProxy?.httpProxy ??
      null
    );
  }

  if (url.protocol === "http:") {
    return (
      env.APP_HTTP_PROXY ??
      env.HTTP_PROXY ??
      env.http_proxy ??
      env.APP_ALL_PROXY ??
      env.ALL_PROXY ??
      env.all_proxy ??
      systemProxy?.httpProxy ??
      null
    );
  }

  return null;
}

export function createProxyAwareFetch(env: ProxyEnv = process.env): typeof fetch {
  return async (input, init) => {
    const targetUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const proxyUrl = getProxyUrlForTarget(targetUrl, env);
    const startedAt = logger.now();
    const context = {
      method: init?.method ?? "GET",
      url: describeFetchTarget(targetUrl),
      proxy: proxyUrl ? describeFetchTarget(proxyUrl) : undefined,
    };

    try {
      const response = proxyUrl
        ? ((undiciFetch(input as Parameters<typeof undiciFetch>[0], {
            ...init,
            dispatcher: new ProxyAgent(proxyUrl),
          } as Parameters<typeof undiciFetch>[1] & { dispatcher: ProxyAgent }) as unknown) as ReturnType<typeof fetch>)
        : fetch(input, init);
      const resolved = await response;

      logger.info("server.fetch.completed", {
        ...context,
        status: resolved.status,
        durationMs: logger.now() - startedAt,
      });
      return resolved;
    } catch (error) {
      logger.error("server.fetch.failed", {
        ...context,
        durationMs: logger.now() - startedAt,
        error: describeError(error),
      });
      throw error;
    }
  };
}

export function describeFetchTarget(targetUrl: string): string {
  const url = new URL(targetUrl);
  return `${url.origin}${url.pathname}`;
}

function isNoProxyHost(hostname: string, noProxy: string | undefined): boolean {
  if (!noProxy) {
    return false;
  }

  return noProxy
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .some((entry) => matchesNoProxyEntry(hostname, entry));
}

function matchesNoProxyEntry(hostname: string, entry: string): boolean {
  if (entry === "*") {
    return true;
  }

  const normalizedEntry = entry.startsWith(".") ? entry.slice(1) : entry;
  return hostname === normalizedEntry || hostname.endsWith(`.${normalizedEntry}`);
}

function getSystemProxyConfig(): SystemProxyConfig | null {
  if (cachedSystemProxyConfig !== undefined) {
    return cachedSystemProxyConfig;
  }

  cachedSystemProxyConfig = readMacOsProxyConfig();
  return cachedSystemProxyConfig;
}

function readMacOsProxyConfig(): SystemProxyConfig | null {
  if (process.platform !== "darwin") {
    return null;
  }

  try {
    return parseMacOsProxyConfig(execFileSync("scutil", ["--proxy"], { encoding: "utf8", timeout: 1000 }));
  } catch {
    return null;
  }
}

export function parseMacOsProxyConfig(output: string): SystemProxyConfig {
  const httpProxy = parseEnabledProxy(output, "HTTP");
  const httpsProxy = parseEnabledProxy(output, "HTTPS");
  const exceptions = parseMacOsProxyExceptions(output);

  return {
    ...(httpProxy ? { httpProxy } : {}),
    ...(httpsProxy ? { httpsProxy } : {}),
    ...(exceptions.length > 0 ? { noProxy: exceptions.join(",") } : {}),
  };
}

function parseEnabledProxy(output: string, prefix: "HTTP" | "HTTPS"): string | undefined {
  if (readProxyValue(output, `${prefix}Enable`) !== "1") {
    return undefined;
  }

  const proxyKey = prefix === "HTTPS" ? "HTTPSProxy" : "HTTPProxy";
  const portKey = prefix === "HTTPS" ? "HTTPSPort" : "HTTPPort";
  const host = readProxyValue(output, proxyKey);
  const port = readProxyValue(output, portKey);

  if (!host || !port) {
    return undefined;
  }

  return `http://${host}:${port}`;
}

function readProxyValue(output: string, key: string): string | undefined {
  const match = output.match(new RegExp(`${key}\\s+:\\s+([^\\n]+)`));
  return match?.[1]?.trim();
}

function parseMacOsProxyExceptions(output: string): string[] {
  const exceptionsBlock = output.match(/ExceptionsList\s+:\s+<array>\s+{(?<body>[\s\S]*?)\n\s+}/)?.groups?.body;

  if (!exceptionsBlock) {
    return [];
  }

  return exceptionsBlock
    .split("\n")
    .map((line) => line.match(/\d+\s+:\s+(.+)$/)?.[1]?.trim())
    .filter((entry): entry is string => Boolean(entry))
    .map((entry) => entry.replace(/^\*\./, "."));
}

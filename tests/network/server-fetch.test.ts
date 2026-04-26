import { describe, expect, it } from "vitest";
import { describeFetchTarget, getProxyUrlForTarget, parseMacOsProxyConfig } from "@/lib/network/server-fetch";

describe("server fetch proxy selection", () => {
  it("uses existing HTTPS proxy environment for HTTPS targets", () => {
    expect(
      getProxyUrlForTarget("https://models.example/v1", {
        https_proxy: "http://127.0.0.1:7890",
      }),
    ).toBe("http://127.0.0.1:7890");
  });

  it("skips the proxy for hosts in NO_PROXY", () => {
    expect(
      getProxyUrlForTarget("http://192.168.3.209:6333/collections", {
        http_proxy: "http://127.0.0.1:7890",
        no_proxy: "localhost,127.0.0.1,192.168.3.209",
      }),
    ).toBeNull();
  });

  it("uses app proxy environment when process proxy variables are not inherited", () => {
    expect(
      getProxyUrlForTarget("https://models.example/v1", {
        APP_HTTPS_PROXY: "http://127.0.0.1:7890",
      }),
    ).toBe("http://127.0.0.1:7890");
  });

  it("falls back to macOS system proxy settings when no environment proxy is present", () => {
    expect(
      getProxyUrlForTarget(
        "https://models.example/v1",
        {},
        () => ({
          httpsProxy: "http://127.0.0.1:7890",
          noProxy: "localhost,127.0.0.1",
        }),
      ),
    ).toBe("http://127.0.0.1:7890");
  });

  it("parses macOS proxy settings without shelling out in tests", () => {
    const config = parseMacOsProxyConfig(`<dictionary> {
  ExceptionsList : <array> {
    0 : 192.168.0.0/16
    1 : localhost
  }
  HTTPEnable : 1
  HTTPPort : 7890
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 7890
  HTTPSProxy : 127.0.0.1
}`);

    expect(config).toEqual({
      httpProxy: "http://127.0.0.1:7890",
      httpsProxy: "http://127.0.0.1:7890",
      noProxy: "192.168.0.0/16,localhost",
    });
  });

  it("describes fetch targets without query parameters", () => {
    expect(describeFetchTarget("https://api.example.com/v1/chat/completions?api_key=secret")).toBe(
      "https://api.example.com/v1/chat/completions",
    );
  });
});

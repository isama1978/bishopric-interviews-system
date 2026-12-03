import { describe, expect, it } from "vitest";
import { getAppBaseUrl } from "./app-url";

describe("getAppBaseUrl", () => {
  it("sin la variable usa localhost:3000", () => {
    expect(getAppBaseUrl({})).toBe("http://localhost:3000");
    expect(getAppBaseUrl({ APP_BASE_URL: "   " })).toBe("http://localhost:3000");
  });

  it("quita la barra final y los espacios", () => {
    expect(getAppBaseUrl({ APP_BASE_URL: " https://agenda.example.com/ " })).toBe(
      "https://agenda.example.com",
    );
    expect(getAppBaseUrl({ APP_BASE_URL: "https://example.com/agenda//" })).toBe(
      "https://example.com/agenda",
    );
  });

  it("en producción exige https; en desarrollo acepta http", () => {
    expect(
      getAppBaseUrl({ APP_BASE_URL: "https://agenda.example.com", NODE_ENV: "production" }),
    ).toBe("https://agenda.example.com");
    expect(() =>
      getAppBaseUrl({ APP_BASE_URL: "http://agenda.example.com", NODE_ENV: "production" }),
    ).toThrow();
    expect(() => getAppBaseUrl({ NODE_ENV: "production" })).toThrow(); // sin variable en producción: localhost por http
    expect(
      getAppBaseUrl({ APP_BASE_URL: "http://192.168.0.10:3000", NODE_ENV: "development" }),
    ).toBe("http://192.168.0.10:3000");
  });

  it("rechaza lo que no es una dirección http o https", () => {
    for (const bad of [
      "agenda.example.com",
      "ftp://example.com",
      "javascript:alert(1)",
      "https://",
    ]) {
      expect(() => getAppBaseUrl({ APP_BASE_URL: bad }), bad).toThrow();
    }
  });
});

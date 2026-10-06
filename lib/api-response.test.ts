import { describe, expect, it } from "vitest";
import { readApiJson } from "./api-response";

describe("readApiJson", () => {
  it("reads normal JSON responses", async () => {
    const response = Response.json({ success: true });
    await expect(readApiJson(response)).resolves.toEqual({ success: true });
  });

  it("turns an HTML gateway timeout into a useful error", async () => {
    const response = new Response("<!doctype html><title>Gateway Timeout</title>", {
      status: 504,
      headers: { "content-type": "text/html" },
    });
    await expect(readApiJson(response)).rejects.toThrow(/timed out/i);
  });

  it("does not expose malformed HTML or JSON parsing details", async () => {
    const response = new Response("<!doctype html>", {
      status: 502,
      headers: { "content-type": "text/html" },
    });
    await expect(readApiJson(response)).rejects.toThrow(/temporarily unavailable/i);
  });
});

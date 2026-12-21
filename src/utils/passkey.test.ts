import { describe, expect, it, vi } from "vitest";
import { isPasskeySupported, serializePasskeyCredential } from "./passkey";

describe("passkey helpers", () => {
  it("reports browser WebAuthn capability", () => {
    expect(typeof isPasskeySupported()).toBe("boolean");
  });

  it("serializes a WebAuthn assertion without secret data", () => {
    const credential = {
      id: "credential-id",
      type: "public-key",
      rawId: new Uint8Array([1, 2, 3]).buffer,
      response: {
        clientDataJSON: new Uint8Array([4, 5]).buffer,
        authenticatorData: new Uint8Array([6, 7]).buffer,
        signature: new Uint8Array([8, 9]).buffer,
        userHandle: null,
      },
    } as unknown as PublicKeyCredential;

    vi.stubGlobal("btoa", (value: string) => Buffer.from(value, "binary").toString("base64"));
    const serialized = serializePasskeyCredential(credential);

    expect(serialized).toMatchObject({ id: "credential-id", type: "public-key" });
    expect(serialized.response).toBeDefined();
  });
});

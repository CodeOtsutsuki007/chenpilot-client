export interface PasskeyChallengeOptions {
  challenge: string;
  rp?: { id?: string; name: string };
  rpId?: string;
  user?: { id: string; name: string; displayName: string };
  userId?: string;
  userName?: string;
  userDisplayName?: string;
  pubKeyCredParams?: Array<{ type: "public-key"; alg: number }>;
  timeout?: number;
  attestation?: AttestationConveyancePreference;
  allowCredentials?: Array<{ id: string; type: "public-key"; transports?: AuthenticatorTransport[] }>;
  excludeCredentials?: Array<{ id: string; type: "public-key"; transports?: AuthenticatorTransport[] }>;
  userVerification?: UserVerificationRequirement;
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function bytesToBase64Url(value: ArrayBuffer): string {
  const bytes = new Uint8Array(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function isPasskeySupported(): boolean {
  return typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator?.credentials?.create === "function" &&
    typeof navigator?.credentials?.get === "function";
}

export async function createPasskeyCredential(options: PasskeyChallengeOptions): Promise<PublicKeyCredential> {
  if (!isPasskeySupported()) throw new Error("Passkeys are not supported by this browser.");

  const userId = options.user?.id ?? options.userId;
  if (!options.rp && !options.rpId) throw new Error("The passkey enrollment response did not include relying-party information.");
  if (!userId || !(options.user?.name ?? options.userName)) {
    throw new Error("The passkey enrollment response did not include a user identifier.");
  }

  const publicKey: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToBytes(options.challenge).buffer,
    rp: options.rp ?? { name: "ChenPilot", id: options.rpId },
    user: {
      id: base64UrlToBytes(userId),
      name: options.user?.name ?? options.userName!,
      displayName: options.user?.displayName ?? options.userDisplayName ?? options.user?.name ?? options.userName!,
    },
    pubKeyCredParams: options.pubKeyCredParams ?? [
      { type: "public-key", alg: -7 },
      { type: "public-key", alg: -257 },
    ],
    timeout: options.timeout,
    attestation: options.attestation ?? "none",
    excludeCredentials: options.excludeCredentials?.map((credential) => ({
      id: base64UrlToBytes(credential.id),
      type: "public-key",
      transports: credential.transports,
    })),
    authenticatorSelection: { residentKey: "preferred", userVerification: options.userVerification ?? "preferred" },
  };

  const credential = await navigator.credentials.create({ publicKey });
  if (!credential || credential.type !== "public-key") throw new Error("Passkey enrollment was cancelled or unavailable.");
  return credential as PublicKeyCredential;
}

export async function getPasskeyCredential(options: PasskeyChallengeOptions): Promise<PublicKeyCredential> {
  if (!isPasskeySupported()) throw new Error("Passkeys are not supported by this browser.");

  const publicKey: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToBytes(options.challenge).buffer,
    rpId: options.rpId ?? options.rp?.id,
    timeout: options.timeout,
    userVerification: options.userVerification ?? "preferred",
    allowCredentials: (options.allowCredentials ?? []).map((credential) => ({
      id: base64UrlToBytes(credential.id),
      type: "public-key",
      transports: credential.transports,
    })),
  };

  const credential = await navigator.credentials.get({ publicKey });
  if (!credential || credential.type !== "public-key") throw new Error("Passkey sign-in was cancelled or unavailable.");
  return credential as PublicKeyCredential;
}

export function serializePasskeyCredential(credential: PublicKeyCredential): Record<string, unknown> {
  const response = credential.response;
  if ("attestationObject" in response) {
    const registration = response as AuthenticatorAttestationResponse;
    return {
      id: credential.id,
      rawId: bytesToBase64Url(credential.rawId),
      type: credential.type,
      response: {
        clientDataJSON: bytesToBase64Url(registration.clientDataJSON),
        attestationObject: bytesToBase64Url(registration.attestationObject),
      },
    };
  }
  const assertion = response as AuthenticatorAssertionResponse;
  return {
    id: credential.id,
    rawId: bytesToBase64Url(credential.rawId),
    type: credential.type,
    response: {
      clientDataJSON: bytesToBase64Url(assertion.clientDataJSON),
      authenticatorData: bytesToBase64Url(assertion.authenticatorData),
      signature: bytesToBase64Url(assertion.signature),
      userHandle: assertion.userHandle ? bytesToBase64Url(assertion.userHandle) : null,
    },
  };
}

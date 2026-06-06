import { Sha256 } from "@aws-crypto/sha256-js";
import { defaultProvider } from "@aws-sdk/credential-provider-node";
import { HttpRequest } from "@smithy/protocol-http";
import { SignatureV4 } from "@smithy/signature-v4";
import { makeHttpRequest } from "./http";

export const signedGraphQLRequest = async (
  endpoint: string,
  body: { query: string; variables?: Record<string, unknown> }
): Promise<unknown> => {
  const url = new URL(endpoint);
  const payload = JSON.stringify(body);

  const request = new HttpRequest({
    protocol: "https:",
    hostname: url.hostname,
    path: url.pathname,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      host: url.hostname,
    },
    body: payload,
  });

  const signer = new SignatureV4({
    credentials: defaultProvider(),
    region: process.env.AWS_REGION!,
    service: "appsync",
    sha256: Sha256,
  });

  const signed = await signer.sign(request);
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(signed.headers)) {
    if (value !== undefined) {
      headers[key] = String(value);
    }
  }

  return makeHttpRequest(endpoint, { method: "POST", headers }, body);
};

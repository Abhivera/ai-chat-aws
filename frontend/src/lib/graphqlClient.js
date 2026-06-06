import { GRAPHQL_API_ENDPOINT, TOKEN_STORAGE_KEY } from "../config/config";

export async function graphqlClient(query, variables = {}) {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(GRAPHQL_API_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  const result = await response.json();
  if (result.errors?.length) {
    const message = result.errors.map((e) => e.message).join("; ");
    throw new Error(message);
  }

  return result.data;
}

import type { AppSyncEvent, LambdaResolverContext } from "../types";

export const getResolverContext = (event: AppSyncEvent): LambdaResolverContext => {
  const identity = event.identity as unknown as Record<string, unknown>;
  if (identity?.userId) {
    return identity as unknown as LambdaResolverContext;
  }
  const ctx = identity?.resolverContext as LambdaResolverContext | undefined;
  if (ctx?.userId) {
    return ctx;
  }
  throw new Error("Unauthorized");
};

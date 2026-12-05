import type { TokensReader } from "@arx/core/persistence";

import type { DexiePersistenceContext } from "../database.js";

export const createTokensReader = (context: DexiePersistenceContext): TokensReader => ({
  listAll() {
    return context.read(async () => {
      await context.ready;

      return await context.db.tokens.toArray();
    });
  },
});

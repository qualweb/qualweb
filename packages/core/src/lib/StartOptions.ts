import type { ClusterOptions } from './ClusterOptions';

/** Options of `QualWeb.start()`. */
export type StartOptions = ClusterOptions & {
  /**
   * - `pool`: evaluates batches of pages on a cluster, with a local Chrome.
   * - `single`: evaluates one url or html document per `evaluate()` call, on a
   *   local or remote Chrome. Errors are thrown to the caller, who is in charge
   *   of concurrency and retries. `maxConcurrency` and `monitor` do not apply.
   *
   * @default 'pool'
   */
  mode?: 'pool' | 'single';
};

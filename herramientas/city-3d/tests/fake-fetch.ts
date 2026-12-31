/** Answers every request of `job` without a network, and puts the real fetch back. */
export async function withFetch<T>(answer: (url: string, signal?: AbortSignal | null) => Response | Promise<Response>, job: () => Promise<T>) {
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => answer(`${url}`, init?.signal)) as typeof fetch;
  try {
    return await job();
  } finally {
    globalThis.fetch = real;
  }
}

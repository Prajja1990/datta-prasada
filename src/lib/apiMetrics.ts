// Per-tab aggregates only. Do not persist request URLs, tokens or customer details.
export const metrics = { requests: 0, errors: 0, ms: 0 };
export const measuredFetch: typeof fetch = async (input, init) => {
  const start = performance.now();
  try {
    const response = await fetch(input, init);
    if (!response.ok) metrics.errors++;
    return response;
  } catch (e) {
    metrics.errors++;
    throw e;
  } finally {
    metrics.requests++;
    metrics.ms += performance.now() - start;
  }
};

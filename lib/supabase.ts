import { createClient } from "@supabase/supabase-js";

const fetchWithFutureJwtRetry: typeof fetch = async (input, init) => {
  const makeRequest = () => input instanceof Request ? input.clone() : input;
  let response = await fetch(makeRequest(), init);
  const retryDelaysMs = [250, 750, 1500];

  for (const delayMs of retryDelaysMs) {
    if (response.status !== 401) return response;
    let responseBody = "";
    try {
      responseBody = await response.clone().text();
    } catch {
      // Keep the original HTTP response if the body cannot be inspected.
    }
    const isFutureJwtFailure = responseBody.includes("PGRST303") || /JWT issued at future/i.test(responseBody);
    if (!isFutureJwtFailure) return response;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    response = await fetch(makeRequest(), init);
  }
  return response;
};

export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase environment variables are missing.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: fetchWithFutureJwtRetry }
  });
}

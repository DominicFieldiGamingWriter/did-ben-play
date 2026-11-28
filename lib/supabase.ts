import { createClient } from "@supabase/supabase-js";

const fetchWithFutureJwtRetry: typeof fetch = async (input, init) => {
  // Keep a reusable copy because fetch consumes a Request body.
  const retryInput = input instanceof Request ? input.clone() : input;
  const response = await fetch(input, init);

  if (response.status !== 401) {
    return response;
  }

  let responseBody = "";
  try {
    responseBody = await response.clone().text();
  } catch {
    // Preserve the original response if its body cannot be inspected.
  }

  const isFutureJwtFailure =
    responseBody.includes("PGRST303") ||
    /JWT issued at future/i.test(responseBody);

  if (!isFutureJwtFailure) {
    return response;
  }

  // Retry only the intermittent future-issued-JWT failure. Persistent or
  // unrelated authentication errors are returned unchanged.
  await new Promise((resolve) => setTimeout(resolve, 350));
  return fetch(retryInput, init);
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

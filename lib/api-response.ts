interface ApiErrorPayload {
  error?: string;
}

function proxyErrorMessage(status: number): string {
  if (status === 504) {
    return "Exam generation timed out before the server could finish. Please try again.";
  }
  if (status === 502 || status === 503) {
    return "The AI service is temporarily unavailable. Please try again shortly.";
  }
  return `The server returned an unexpected response (${status}). Please try again.`;
}

/**
 * App Hosting and other proxies can return an HTML error page before a Next.js
 * route gets a chance to return JSON. Read the body once and turn that case into
 * a useful application error instead of exposing JSON.parse's "Unexpected <".
 */
export async function readApiJson<T extends ApiErrorPayload>(response: Response): Promise<T> {
  const body = await response.text();
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";

  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(body) as T;
    } catch {
      throw new Error(proxyErrorMessage(response.status));
    }
  }

  if (!response.ok) throw new Error(proxyErrorMessage(response.status));

  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error("The server returned an invalid response. Please try again.");
  }
}

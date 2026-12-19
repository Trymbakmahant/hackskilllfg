import "server-only";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function privateJson(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function failure(error: unknown) {
  if (error instanceof HttpError)
    return privateJson({ error: error.message }, error.status);
  console.error(
    "Unhandled API error",
    error instanceof Error ? error.name : "",
  );
  return privateJson({ error: "Something went wrong. Please try again." }, 500);
}

const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
};

// Browsers label every request. Reject anything not sent by this origin's pages.
export function assertSameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none")
    throw new HttpError(403, "Requests must come from Yearmark.");
  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!site && origin && host && hostOf(origin) !== host)
    throw new HttpError(403, "Requests must come from Yearmark.");
}

// Stop reading as soon as the body passes the limit, even without Content-Length.
export async function readJson(
  request: Request,
  limit: number,
): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new HttpError(415, "Expected JSON.");
  if (Number(request.headers.get("content-length")) > limit)
    throw new HttpError(413, "This request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Missing request body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new HttpError(413, "This request is too large.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Malformed JSON.");
  }
}

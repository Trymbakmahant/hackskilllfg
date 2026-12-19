// One place for client calls: network drops and non-JSON gateway pages get a plain retry message.
export async function api<T>(
  url: string,
  init: RequestInit | undefined,
  fallback: string,
): Promise<T> {
  const response = await fetch(url, init).catch(() => {
    throw new Error("You seem to be offline. Check your connection and retry.");
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error || fallback);
  return data as T;
}

export const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

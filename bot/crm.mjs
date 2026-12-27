export async function sendOrder(env, key, order, request = fetch) {
  const url = new URL("/api/telegram", env.CRM_URL);
  if (
    url.protocol !== "https:" &&
    !url.hostname.endsWith(".railway.internal") &&
    !["127.0.0.1", "localhost"].includes(url.hostname)
  )
    throw Error("Use private Railway networking or HTTPS");
  try {
    const res = await request(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + env.CRM_BOT_SECRET,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ key, order }),
    });
    if (res.status === 409) return { conflict: true };
    if (!res.ok) {
      console.error("CRM HTTP", res.status);
      return {};
    }
    const { id } = await res.json();
    return Number.isSafeInteger(id) && id > 0 ? { id } : {};
  } catch {
    return {};
  }
}

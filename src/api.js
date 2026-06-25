async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || "Request failed"), {
      status: response.status,
      data
    });
  }
  return data;
}

export function getHealth() {
  return requestJson("/api/health");
}

export function getOptions() {
  return requestJson("/api/options");
}

export function createSession(payload) {
  return requestJson("/api/sessions", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function retrySession(id) {
  return requestJson(`/api/sessions/${id}/retry`, {
    method: "POST",
    body: JSON.stringify({})
  });
}

export function listSessions() {
  return requestJson("/api/sessions?limit=200");
}

export function deleteSession(id) {
  return requestJson(`/api/sessions/${id}`, {
    method: "DELETE"
  });
}

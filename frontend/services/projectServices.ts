import api from "../lib/axios";

function authHeaders() {
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token") || sessionStorage.getItem("token")
      : null;
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export const listProjects = async () => {
  const response = await api.get("/projects", { headers: authHeaders() });
  return response.data;
};

export const createProject = async (data: { name: string; slug: string }) => {
  const response = await api.post("/projects", data, {
    headers: authHeaders(),
  });
  return response.data;
};

export const createApiKey = async (projectId: string, name = "Default Key") => {
  const response = await api.post(
    `/projects/${projectId}/keys`,
    { name },
    { headers: authHeaders() },
  );
  return response.data;
};

export const getProjectOverview = async (projectId: string) => {
  const response = await api.get(`/projects/${projectId}/overview`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const listProjectEndpoints = async (projectId: string) => {
  const response = await api.get(`/projects/${projectId}/endpoints`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const listProjectEvents = async (projectId: string, type?: string) => {
  const response = await api.get(`/projects/${projectId}/events`, {
    params: type ? { type } : undefined,
    headers: authHeaders(),
  });
  return response.data;
};

export const listProjectDlq = async (projectId: string) => {
  const response = await api.get(`/projects/${projectId}/dlq`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const replayProjectDelivery = async (
  projectId: string,
  deliveryId: string,
) => {
  const response = await api.post(
    `/projects/${projectId}/dlq/${deliveryId}/replay`,
    {},
    { headers: authHeaders() },
  );
  return response.data;
};

export const listApiKeys = async (projectId: string) => {
  const response = await api.get(`/projects/${projectId}/keys`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const revokeApiKey = async (projectId: string, keyId: string) => {
  const response = await api.delete(`/projects/${projectId}/keys/${keyId}`, {
    headers: authHeaders(),
  });
  return response.data;
};

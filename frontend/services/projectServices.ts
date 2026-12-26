import api from "../lib/axios";
import { authHeaders } from "../lib/session";

export const listProjects = async () => {
  const response = await api.get("/projects", { headers: authHeaders() });
  return response.data;
};

export const createProject = async (data: { name: string }) => {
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

export const getProjectOverview = async (
  projectId: string,
  range: "24h" | "7d" | "30d" = "24h",
) => {
  const response = await api.get(`/projects/${projectId}/overview`, {
    params: { range },
    headers: authHeaders(),
  });
  return response.data;
};

export const listProjectEndpoints = async (
  projectId: string,
  cursor?: string,
) => {
  const response = await api.get(`/projects/${projectId}/endpoints`, {
    params: { cursor },
    headers: authHeaders(),
  });
  return response.data;
};

export const listProjectEvents = async (
  projectId: string,
  filters?: { q?: string; status?: string; range?: string; cursor?: string },
) => {
  const response = await api.get(`/projects/${projectId}/events`, {
    params: {
      ...(filters?.q ? { q: filters.q } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.range && filters.range !== "all"
        ? { range: filters.range }
        : {}),
      ...(filters?.cursor ? { cursor: filters.cursor } : {}),
    },
    headers: authHeaders(),
  });
  return response.data;
};

export const listProjectDlq = async (projectId: string, cursor?: string) => {
  const response = await api.get(`/projects/${projectId}/dlq`, {
    params: { cursor },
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

export const getProjectEventDetail = async (
  projectId: string,
  eventId: string,
) => {
  const response = await api.get(`/projects/${projectId}/events/${eventId}`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const getProjectEndpointDetail = async (
  projectId: string,
  endpointId: string,
) => {
  const response = await api.get(
    `/projects/${projectId}/endpoints/${endpointId}`,
    { headers: authHeaders() },
  );
  return response.data;
};

export const rotateProjectEndpointSecret = async (
  projectId: string,
  endpointId: string,
  replacePrevious: boolean,
) => {
  const response = await api.post(
    `/projects/${projectId}/endpoints/${endpointId}/rotate-secret`,
    { replacePrevious },
    { headers: authHeaders() },
  );
  return response.data;
};

export const sendProjectTestEvent = async (
  projectId: string,
  endpointId?: string,
) => {
  const response = await api.post(
    `/projects/${projectId}/test-event`,
    { endpointId },
    { headers: authHeaders() },
  );
  return response.data;
};

export const createTestInbox = async (projectId: string) => {
  const response = await api.post(
    `/projects/${projectId}/inboxes`,
    {},
    { headers: authHeaders() },
  );
  return response.data;
};

export const listTestInboxes = async (projectId: string) => {
  const response = await api.get(`/projects/${projectId}/inboxes`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const listInboxRequests = async (
  projectId: string,
  inboxId: string,
) => {
  const response = await api.get(
    `/projects/${projectId}/inboxes/${inboxId}/requests`,
    { headers: authHeaders() },
  );
  return response.data;
};

export const deleteTestInbox = async (projectId: string, inboxId: string) => {
  const response = await api.delete(`/projects/${projectId}/inboxes/${inboxId}`, {
    headers: authHeaders(),
  });
  return response.data;
};

export const createProjectEndpoint = async (
  projectId: string,
  data: { url: string; subscriptions: string[]; customerId: string | null },
) => {
  const response = await api.post(`/projects/${projectId}/endpoints`, data, {
    headers: authHeaders(),
  });
  return response.data;
};

export const updateProjectEndpoint = async (
  projectId: string,
  endpointId: string,
  data: {
    url?: string;
    subscriptions?: string[];
    customerId?: string | null;
    status?: "active" | "disabled";
  },
) => {
  const response = await api.patch(
    `/projects/${projectId}/endpoints/${endpointId}`,
    data,
    { headers: authHeaders() },
  );
  return response.data;
};

export const deleteProjectEndpoint = async (
  projectId: string,
  endpointId: string,
) => {
  const response = await api.delete(
    `/projects/${projectId}/endpoints/${endpointId}`,
    { headers: authHeaders() },
  );
  return response.data;
};

export const replayEndpointFailures = async (
  projectId: string,
  endpointId: string,
  range: { since: string; until?: string },
) => {
  const response = await api.post(
    `/projects/${projectId}/endpoints/${endpointId}/replay`,
    range,
    { headers: authHeaders() },
  );
  return response.data;
};

export const updateProject = async (
  projectId: string,
  data: { name: string },
) => {
  const response = await api.patch(`/projects/${projectId}`, data, {
    headers: authHeaders(),
  });
  return response.data;
};

export const deleteProject = async (projectId: string) => {
  const response = await api.delete(`/projects/${projectId}`, {
    headers: authHeaders(),
  });
  return response.data;
};

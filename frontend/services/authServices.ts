import api from "../lib/axios";
import { authHeaders } from "../lib/session";

interface LoginData {
  email: string;
  password: string;
}
interface RegisterData {
  name: string;
  email: string;
  password: string;
}

export const loginUser = async (data: LoginData) => {
  const response = await api.post("/auth/login", data);

  return response.data;
};

export const registerUser = async (data: RegisterData) => {
  const response = await api.post("/auth/register", data);

  return response.data;
};

export const getMe = async () => {
  const response = await api.get("/auth/getme", { headers: authHeaders() });

  return response.data;
};

export const requestPasswordReset = async (email: string) => {
  const response = await api.post("/auth/forgot-password", { email });
  return response.data;
};

export const resetPassword = async (token: string, password: string) => {
  const response = await api.post("/auth/reset-password", { token, password });
  return response.data;
};

export const verifyEmail = async (token: string) => {
  const response = await api.post("/auth/verify-email", { token });
  return response.data;
};

export const resendVerification = async () => {
  const response = await api.post(
    "/auth/resend-verification",
    {},
    { headers: authHeaders() },
  );
  return response.data;
};

export const updateName = async (name: string) => {
  const response = await api.patch("/auth/me", { name }, { headers: authHeaders() });
  return response.data;
};

export const changeEmail = async (email: string, password: string) => {
  const response = await api.post(
    "/auth/change-email",
    { email, password },
    { headers: authHeaders() },
  );
  return response.data;
};

export const changePassword = async (currentPassword: string, newPassword: string) => {
  const response = await api.post(
    "/auth/change-password",
    { currentPassword, newPassword },
    { headers: authHeaders() },
  );
  return response.data;
};

export const deleteAccount = async (password: string) => {
  const response = await api.delete("/auth/me", {
    data: { password },
    headers: authHeaders(),
  });
  return response.data;
};

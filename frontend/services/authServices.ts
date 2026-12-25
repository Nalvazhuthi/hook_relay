import api from "../lib/axios";

interface LoginData {
  email: String;
  password: String;
}
interface RegisterData {
  name: String;
  email: String;
  password: String;
}

export const loginUser = async (data: LoginData) => {
  const response = await api.post("/auth/login", data);

  return response.data;
};

export const registerUser = async (data: RegisterData) => {
  const response = await api.post("/auth/register", data);

  return response.data;
};

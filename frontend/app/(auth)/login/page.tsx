"use client";
import { useState } from "react";
import Link from "next/link";
import {
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  RelayMark,
} from "@/assets/svgExport";
import axios from "axios";
import { loginUser } from "@/services/authServices";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const route = useRouter();

  const [userData, setUserData] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUserData({
      ...userData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      const response = await loginUser(userData);

      const { token, user } = response;

      if (rememberMe && token) {
        localStorage.setItem("token", token);
      } else {
        sessionStorage.setItem("token", token);
      }
      setError("");
      route.push("/");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        setError(error.response?.data?.message || "Login failed");
      } else {
        setError("An unexpected error occurred");
      }
    }
  };
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0A12] text-zinc-100">
      {/* Centered Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12121C] p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B45FF] text-white">
                <RelayMark className="h-4 w-4" />
              </span>
              <span className="text-lg font-semibold tracking-tight text-white">
                HookRelay
              </span>
            </div>

            <h1 className="mt-6 text-2xl font-bold tracking-tight text-white">
              Sign in to your account
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Manage events, endpoints and deliveries.
            </p>
          </div>

          <form onSubmit={(e) => handleSubmit(e)} className="mt-8 space-y-5">
            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-zinc-300"
              >
                Email address
              </label>
              <div className="relative mt-2">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-zinc-500">
                  <MailIcon className="h-4 w-4" />
                </span>
                <input
                  id="email"
                  type="email"
                  value={userData.email}
                  placeholder="Enter your email"
                  className="w-full rounded-lg border border-white/10 bg-[#171724] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#5B45FF] focus:ring-2 focus:ring-[#5B45FF]/25"
                  name="email"
                  onChange={(e) => handleChange(e)}
                />
              </div>
            </div>
            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-zinc-300"
              >
                Password
              </label>
              <div className="relative mt-2">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-zinc-500">
                  <LockIcon className="h-4 w-4" />
                </span>
                <input
                  id="password"
                  name="password"
                  value={userData.password}
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-white/10 bg-[#171724] py-2.5 pl-10 pr-10 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#5B45FF] focus:ring-2 focus:ring-[#5B45FF]/25"
                  onChange={(e) => handleChange(e)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-3 flex items-center text-zinc-500 transition hover:text-zinc-300"
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            {/* Remember me & Forgot password */}
            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-[#171724] accent-[#5B45FF]"
                />
                <span>Remember me</span>
              </label>
              <Link
                href="#"
                className="font-medium text-[#7C6AFF] transition hover:text-[#9889FF]"
              >
                Forgot password?
              </Link>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                {error}
              </div>
            )}

            {/* Sign In Button */}
            <button
              type="submit"
              className="w-full rounded-lg bg-[#5B45FF] py-2.5 text-sm font-semibold text-white transition hover:bg-[#6A56FF] active:scale-[0.99] cursor-pointer"
            >
              Sign in
            </button>
            {/* Divider */}
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-white/10" />
              <span className="mx-3 text-xs text-zinc-500">or</span>
              <div className="flex-grow border-t border-white/10" />
            </div>
          </form>

          <p className="mt-4 text-center text-xs text-zinc-400">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="font-medium text-[#7C6AFF] transition hover:text-[#9889FF]"
            >
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

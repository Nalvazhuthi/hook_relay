"use client";

import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import {
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  RelayMark,
  UserIcon,
} from "@/assets/svgExport";
import { saveToken } from "@/lib/session";
import { registerUser } from "@/services/authServices";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const route = useRouter();
  const [userData, setUserData] = useState({
    name: "",
    email: "",
    password: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUserData({
      ...userData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    try {
      const { token } = await registerUser(userData);
      saveToken(token, false);
      setError("");
      route.push("/overview?welcome=1");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        setError(error.response?.data?.message || "Registration failed");
      } else {
        setError("An unexpected error occurred");
      }
    }
  };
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
              Create your account
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Manage events, endpoints and deliveries.
            </p>
          </div>

          <form onSubmit={(e) => handleSubmit(e)} className="mt-8 space-y-5">
            {/* Full Name */}
            <div>
              <label
                htmlFor="name"
                className="block text-xs font-medium text-zinc-300"
              >
                Full name
              </label>
              <div className="relative mt-2">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-zinc-500">
                  <UserIcon className="h-4 w-4" />
                </span>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  maxLength={100}
                  autoComplete="name"
                  value={userData.name}
                  placeholder="Enter your name"
                  className="w-full rounded-lg border border-white/10 bg-[#171724] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#5B45FF] focus:ring-2 focus:ring-[#5B45FF]/25"
                  onChange={(e) => handleChange(e)}
                />
              </div>
            </div>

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
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={userData.email}
                  placeholder="Enter your email"
                  className="w-full rounded-lg border border-white/10 bg-[#171724] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#5B45FF] focus:ring-2 focus:ring-[#5B45FF]/25"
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
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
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

            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400">
                {error}
              </div>
            )}

            {/* Create Account Button */}
            <button
              type="submit"
              className="w-full rounded-lg bg-[#5B45FF] py-2.5 text-sm font-semibold text-white transition hover:bg-[#6A56FF] active:scale-[0.99]"
            >
              Create account
            </button>

            {/* Divider */}
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-white/10" />
              <span className="mx-3 text-xs text-zinc-500">or</span>
              <div className="flex-grow border-t border-white/10" />
            </div>
          </form>

          <p className="mt-4 text-center text-xs text-zinc-400">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-[#7C6AFF] transition hover:text-[#9889FF]"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

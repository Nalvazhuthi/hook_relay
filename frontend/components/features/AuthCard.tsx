import Link from "next/link";
import { RelayMark } from "@/assets/svgExport";

/** The frame shared by the password reset and email verification pages. */
export default function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0A0A12] px-4 py-12 text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12121C] p-8 shadow-2xl">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B45FF] text-white">
              <RelayMark className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-white">HookRelay</span>
          </Link>
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-white">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-zinc-400">{description}</p>}
        </div>
        <div className="mt-8">{children}</div>
        <p className="mt-6 text-center text-xs text-zinc-400">
          <Link href="/login" className="font-medium text-[#7C6AFF] hover:text-[#9889FF]">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}

export const authInput =
  "mt-2 w-full rounded-lg border border-white/10 bg-[#171724] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#5B45FF] focus:ring-2 focus:ring-[#5B45FF]/25";
export const authButton =
  "w-full rounded-lg bg-[#5B45FF] py-2.5 text-sm font-semibold text-white transition hover:bg-[#6A56FF] disabled:opacity-50";
export const authError =
  "rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400";
export const authNotice =
  "rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400";

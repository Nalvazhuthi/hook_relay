import Link from "next/link";
import { RelayMark } from "@/assets/svgExport";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
        <RelayMark className="h-6 w-6" />
      </div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-primary">
        404 Error
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>

      <Link
        href="/"
        className="mt-8 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
      >
        <span>←</span>
        <span>Back to the home page</span>
      </Link>
    </div>
  );
}

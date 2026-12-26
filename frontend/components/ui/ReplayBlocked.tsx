import Link from "next/link";

/** Shown instead of a Replay button, because the server refuses disabled endpoints. */
export default function ReplayBlocked() {
  return (
    <span className="text-xs text-muted">
      Endpoint disabled.{" "}
      <Link href="/endpoints" className="font-medium text-primary hover:underline">
        Enable it to replay
      </Link>
    </span>
  );
}

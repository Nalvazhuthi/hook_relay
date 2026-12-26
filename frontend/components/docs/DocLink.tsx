import Link from "next/link";
import { docHref, type DocSlug, type SectionId } from "./nav";

/** A link inside the guide. TypeScript reports pages and sections that don't exist. */
export default function DocLink<S extends DocSlug>({
  to,
  at,
  children,
}: {
  to: S;
  at?: SectionId<S>;
  children: React.ReactNode;
}) {
  return <Link href={`${docHref(to)}${at ? `#${at}` : ""}`}>{children}</Link>;
}

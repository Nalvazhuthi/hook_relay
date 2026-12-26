import type { Metadata } from "next";
import Link from "next/link";
import { DOC_PAGES, DOC_SLUGS, docHref, sectionsOf, type DocSlug, type SectionId } from "./nav";

export const docMetadata = (slug: DocSlug): Metadata => ({
  title: `${DOC_PAGES[slug].title} | HookRelay Docs`,
  description: DOC_PAGES[slug].description,
});

// Styles plain tags, so the pages stay easy to read and write.
const PROSE = [
  "space-y-4 text-[15px] leading-7 text-foreground/80",
  "[&_a]:font-medium [&_a]:text-[color-mix(in_srgb,var(--primary)_65%,var(--foreground))] [&_a]:underline [&_a]:underline-offset-2",
  "[&_strong]:font-semibold [&_strong]:text-foreground",
  "[&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground",
  "[&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5",
  "[&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5",
  "[&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-surface-muted [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5",
  "[&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.85em] [&_:not(pre)>code]:text-foreground [&_:not(pre)>code]:[overflow-wrap:break-word]",
].join(" ");

type DocPageProps<S extends DocSlug> = {
  slug: S;
  /** One entry for each section in nav.ts. TypeScript reports a missing one. */
  body: Record<SectionId<S>, React.ReactNode>;
};

export default function DocPage<S extends DocSlug>({ slug, body }: DocPageProps<S>) {
  const page = DOC_PAGES[slug];
  const sections = sectionsOf(slug);
  const index = DOC_SLUGS.indexOf(slug);
  const previous = DOC_SLUGS[index - 1];
  const next = DOC_SLUGS[index + 1];

  return (
    <div className="gap-10 xl:grid xl:grid-cols-[minmax(0,1fr)_11rem]">
      <article className="min-w-0 max-w-3xl">
        <header className="border-b border-border pb-6">
          <p className="text-sm font-medium text-primary">{page.group}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground">{page.title}</h1>
          <p className="mt-3 text-base leading-7 text-muted">{page.description}</p>
        </header>

        {sections.map(([id, title]) => (
          <section key={id} id={id} className="scroll-mt-6 pt-10">
            <h2 className="group text-xl font-bold tracking-tight text-foreground">
              <a href={`#${id}`}>
                {title}
                <span
                  aria-hidden
                  className="ml-2 text-primary opacity-0 transition group-hover:opacity-100"
                >
                  #
                </span>
              </a>
            </h2>
            <div className={`mt-4 ${PROSE}`}>{(body as Record<string, React.ReactNode>)[id]}</div>
          </section>
        ))}

        <nav
          aria-label="Previous and next page"
          className="mt-14 grid gap-3 border-t border-border pt-6 sm:grid-cols-2"
        >
          {previous !== undefined ? <PageLink slug={previous} label="Previous" /> : <span />}
          {next !== undefined && <PageLink slug={next} label="Next" />}
        </nav>
      </article>

      <nav aria-label="On this page" className="hidden xl:block">
        <div className="sticky top-6 border-l border-border pl-4 text-[13px] leading-5">
          <p className="font-semibold text-foreground">On this page</p>
          <ul className="mt-3 space-y-2.5">
            {sections.map(([id, title]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-muted transition hover:text-foreground">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </div>
  );
}

function PageLink({ slug, label }: { slug: DocSlug; label: "Previous" | "Next" }) {
  return (
    <Link
      href={docHref(slug)}
      className={`rounded-xl border border-border bg-surface px-5 py-4 transition hover:border-primary/60 ${
        label === "Next" ? "sm:text-right" : ""
      }`}
    >
      <span className="block text-xs text-muted">{label}</span>
      <span className="mt-0.5 block text-sm font-semibold text-foreground">
        {DOC_PAGES[slug].title}
      </span>
    </Link>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOC_PAGES, DOC_SLUGS, docHref, sectionsOf } from "./nav";

const GROUPS = [...new Set(DOC_SLUGS.map((slug) => DOC_PAGES[slug].group))];
const INDEX = DOC_SLUGS.flatMap((slug) => {
  const { title, description, keywords } = DOC_PAGES[slug];
  return [
    { href: docHref(slug), title, page: "", text: `${title} ${description} ${keywords}`.toLowerCase() },
    ...sectionsOf(slug).map(([id, section]) => ({
      href: `${docHref(slug)}#${id}`,
      title: section,
      page: title,
      text: `${section} ${title}`.toLowerCase(),
    })),
  ];
});

/** Every page, and a search through titles, descriptions and keywords. */
function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = INDEX.filter((item) => words.every((word) => item.text.includes(word)));

  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search the docs"
        aria-label="Search the docs"
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
      />
      {words.length > 0 ? (
        <ul className="mt-4 space-y-1">
          {results.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={() => {
                  setQuery("");
                  onNavigate?.();
                }}
                className="block rounded-lg px-3 py-2 text-sm text-foreground transition hover:bg-surface-muted"
              >
                {item.title}
                {item.page && <span className="block text-xs text-muted">{item.page}</span>}
              </Link>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted">
              Nothing found. Try one word, such as “retry”.
            </li>
          )}
        </ul>
      ) : (
        GROUPS.map((group) => (
          <div key={group} className="mt-6">
            <p className="px-3 text-xs font-semibold text-foreground">{group}</p>
            <ul className="mt-2 space-y-0.5">
              {DOC_SLUGS.filter((slug) => DOC_PAGES[slug].group === group).map((slug) => {
                const current = pathname === docHref(slug);
                return (
                  <li key={slug}>
                    <Link
                      href={docHref(slug)}
                      onClick={onNavigate}
                      aria-current={current ? "page" : undefined}
                      className={`block rounded-lg px-3 py-1.5 text-sm transition ${
                        current
                          ? "bg-primary/12 font-semibold text-primary"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {DOC_PAGES[slug].title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </>
  );
}

export default function DocsNav() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground"
        >
          All docs pages
          <span aria-hidden>{open ? "−" : "+"}</span>
        </button>
        {open && (
          <nav aria-label="Docs" className="mt-3 rounded-xl border border-border bg-surface/50 p-3">
            <NavList onNavigate={() => setOpen(false)} />
          </nav>
        )}
      </div>
      <nav
        aria-label="Docs"
        className="sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto pb-6 pr-1 lg:block"
      >
        <NavList />
      </nav>
    </>
  );
}

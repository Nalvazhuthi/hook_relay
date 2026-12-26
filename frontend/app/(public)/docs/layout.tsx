import DocsNav from "@/components/docs/DocsNav";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="gap-10 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="mb-8 lg:mb-0">
        <DocsNav />
      </div>
      {children}
    </div>
  );
}

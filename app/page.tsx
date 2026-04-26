import { DocumentWorkbench } from "@/features/workbench/document-workbench";

export default function HomePage() {
  return (
    <main className="document-workbench h-screen overflow-hidden text-[var(--color-ink)]">
      <DocumentWorkbench />
    </main>
  );
}

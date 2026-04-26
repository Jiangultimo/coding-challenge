import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function read(path: string) {
  return readFileSync(path, "utf8");
}

describe("focused document workbench design system", () => {
  it("defines paper, ink, accent, and display/body tokens globally", () => {
    const globals = read("app/globals.css");

    expect(globals).toContain("--color-paper: #f3efe2");
    expect(globals).toContain("--color-ink: #181713");
    expect(globals).toContain("--color-accent: #d9572a");
    expect(globals).toContain("--font-display:");
    expect(globals).toContain("--font-sans:");
    expect(globals).not.toContain("color-scheme: dark");
  });

  it("keeps the page focused on the document workbench actions", () => {
    const page = read("app/page.tsx");
    const workbench = read("features/workbench/document-workbench.tsx");

    expect(page).toContain("document-workbench");
    expect(page).toContain("h-screen");
    expect(page).toContain("overflow-hidden");
    expect(page).toContain("<DocumentWorkbench />");
    expect(workbench).toContain("min-h-0");
    expect(workbench).toContain("<DocumentUpload />");
    expect(workbench).toContain("<DocumentList />");
    expect(workbench).toContain("<ChatPanel");
    expect(workbench).toContain("<PdfPreview");
    expect(page).not.toContain("Document Salon");
    expect(page).not.toContain("Grounded PDF Conversation");
    expect(page).not.toContain("organic-evidence-ring");
    expect(page).not.toContain("Citation-first");
  });

  it("uses crisp workbench primitives instead of decorative warm cards", () => {
    const button = read("components/ui/button.tsx");
    const card = read("components/ui/card.tsx");
    const badge = read("components/ui/badge.tsx");

    expect(button).toContain("bg-[var(--color-ink)]");
    expect(button).toContain("shadow-[4px_4px_0_var(--color-accent)]");
    expect(card).toContain("border border-[var(--color-line)]");
    expect(card).toContain("bg-[var(--color-panel)]");
    expect(badge).toContain("border-[var(--color-line)]");
    expect(card).not.toContain("organic");
  });
});

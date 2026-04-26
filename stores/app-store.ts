"use client";

import { create } from "zustand";

interface AppState {
  activeDocumentId: string | null;
  draftQuestion: string;
  setActiveDocumentId(id: string | null): void;
  setDraftQuestion(value: string): void;
}

export const useAppStore = create<AppState>((set) => ({
  activeDocumentId: null,
  draftQuestion: "",
  setActiveDocumentId: (id) => set({ activeDocumentId: id }),
  setDraftQuestion: (value) => set({ draftQuestion: value }),
}));

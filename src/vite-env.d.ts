/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SCORE_GATE_URL?: string;
  readonly VITE_SCORE_GATE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

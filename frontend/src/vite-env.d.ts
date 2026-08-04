/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ASSISTANT_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SIP_WSS_SERVER: string;
  readonly VITE_SIP_DOMAIN: string;
  readonly VITE_SIP_OUTBOUND_PROXY: string;
  readonly VITE_SIP_USERNAME: string;
  readonly VITE_SIP_PASSWORD: string;
  readonly VITE_SIP_DISPLAY_NAME: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

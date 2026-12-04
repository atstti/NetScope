declare const __NETSCOPE_VERSION__: string

interface Window {
  netscope?: { version(): Promise<string> }
}

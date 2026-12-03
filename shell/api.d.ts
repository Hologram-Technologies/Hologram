// Types of @holospace/api (api.mjs): WebContainers' public surface as @webcontainer/api 1.5.x and 1.6.x declare it,
// written for Holospace, plus `holospace`, what Holospace adds. test/types/ checks with tsc that every public member
// and export of @webcontainer/api 1.5.3 and 1.6.4 is met by these, and that the webcontainers.io quickstart compiles
// against them with its import changed and nothing else.

export type Unsubscribe = () => void;
export interface FileSystemTree { [name: string]: DirectoryNode | FileNode | SymlinkNode }
export interface DirectoryNode { directory: FileSystemTree }
export interface FileNode { file: { contents: string | Uint8Array } }
export interface SymlinkNode { file: { symlink: string } }

export type BufferEncoding = "ascii" | "utf8" | "utf-8" | "utf16le" | "ucs2" | "ucs-2" | "base64" | "base64url" | "latin1" | "binary" | "hex";
export interface DirEnt<T> { name: T; isFile(): boolean; isDirectory(): boolean }
export interface IFSWatcher { close(): void }
export type FSWatchOptions = { encoding?: BufferEncoding | null; persistent?: boolean; recursive?: boolean } | string | null;
export type FSWatchCallback = (event: "rename" | "change", filename: string | Uint8Array) => void;

export interface FileSystemAPI {
  readdir(path: string, options: "buffer" | { encoding: "buffer"; withFileTypes?: false }): Promise<Uint8Array[]>;
  readdir(path: string, options?: { encoding?: BufferEncoding | null; withFileTypes?: false } | BufferEncoding | null): Promise<string[]>;
  readdir(path: string, options: { encoding: "buffer"; withFileTypes: true }): Promise<DirEnt<Uint8Array>[]>;
  readdir(path: string, options: { encoding?: BufferEncoding | null; withFileTypes: true }): Promise<DirEnt<string>[]>;
  readFile(path: string, encoding?: null): Promise<Uint8Array>;
  readFile(path: string, encoding: BufferEncoding): Promise<string>;
  writeFile(path: string, data: string | Uint8Array, options?: string | { encoding?: string | null } | null): Promise<void>;
  mkdir(path: string, options?: { recursive?: false }): Promise<void>;
  mkdir(path: string, options: { recursive: true }): Promise<string>;
  rm(path: string, options?: { force?: boolean; recursive?: boolean }): Promise<void>;
  rename(oldPath: string, newPath: string): Promise<void>;
  watch(filename: string, options?: FSWatchOptions, listener?: FSWatchCallback): IFSWatcher;
  watch(filename: string, listener?: FSWatchCallback): IFSWatcher;
}

export interface WebContainerProcess {
  exit: Promise<number>;
  input: WritableStream<string>;
  output: ReadableStream<string>;
  kill(): void;
  resize(dimensions: { cols: number; rows: number }): void;
}
export interface SpawnOptions {
  cwd?: string;
  env?: Record<string, string | number | boolean>;
  output?: boolean;
  terminal?: { cols: number; rows: number };
}

export declare enum PreviewMessageType {
  UncaughtException = "PREVIEW_UNCAUGHT_EXCEPTION",
  UnhandledRejection = "PREVIEW_UNHANDLED_REJECTION",
  ConsoleError = "PREVIEW_CONSOLE_ERROR",
}
interface BasePreviewMessage { previewId: string; port: number; pathname: string; search: string; hash: string }
export type PreviewMessage = (
  | { type: PreviewMessageType.UncaughtException | PreviewMessageType.UnhandledRejection; message: string; stack: string | undefined }
  | { type: PreviewMessageType.ConsoleError; args: any[]; stack: string }
) & BasePreviewMessage;
export interface PreviewScriptOptions { type?: "module" | "importmap"; defer?: boolean; async?: boolean }
export interface ExportOptions { format?: "json" | "binary" | "zip"; includes?: string[]; excludes?: string[] }
export type CodeEventType = "open" | "diff";
export interface CodeEventFile { filepath: string; line?: number; column?: number }
export interface CodeEvent { files: CodeEventFile[] }
export interface LoadFilesOptions { mountPoint?: string }

export type PortListener = (port: number, type: "open" | "close", url: string) => void;
export type ServerReadyListener = (port: number, url: string) => void;
export type PreviewMessageListener = (message: PreviewMessage) => void;
export type ErrorListener = (error: { message: string }) => void;
export type OpenListener = (text: string) => void;
export type CodeListener = (type: CodeEventType, event: CodeEvent) => void;

export interface AuthInitOptions { editorOrigin?: string; clientId: string; scope: string }
export interface AuthFailedError { status: "auth-failed"; error: string; description: string }
export interface AuthAPI {
  init(options: AuthInitOptions): { status: "need-auth" | "authorized" } | AuthFailedError;
  startAuthFlow(options?: { popup?: boolean }): void;
  loggedIn(): Promise<void>;
  logout(options?: { ignoreRevokeError?: boolean }): Promise<void>;
  on(event: "logged-out" | "auth-failed", listener: (...args: any[]) => void): Unsubscribe;
}

/** Holospace's options beside WebContainers' own. */
export interface BootOptions {
  coep?: "require-corp" | "credentialless" | "none";
  workdirName?: string;
  forwardPreviewErrors?: boolean | "exceptions-only";
  /** Restore the tree kept under `name` and keep every change (persist.mjs), in `store` or the browser's best. */
  persist?: { name: string; store?: unknown };
  /** Where previews are served: zones tried in order, each held to the pinned preview files (preview-host.mjs). */
  preview?: { zones: (string | { zone: string; scheme?: "https" | "http" })[] };
  /** Kernels already opened (kernel.mjs's openKernels); otherwise the pinned ones are opened. */
  kernels?: unknown;
  /** Open the kernels and transpile commands early (default true). */
  warm?: boolean;
  /** The version `node` reports (vMAJOR.MINOR.PATCH); its behaviour is Node 22's, whatever it reports. */
  nodeVersion?: string;
}

/** What Holospace adds to a WebContainer. */
export interface HolospaceExtras {
  readonly vfs: unknown;
  readonly commands: { add(name: string, bytes: Uint8Array | ArrayBuffer): void; remove(name: string): boolean; list(): string[] };
  readonly persist: { flush(): Promise<string>; label(): string | null };
  install(options?: { cwd?: string; registry?: string; platform?: { os: string; cpu: string } }): Promise<{ packages: number; fetched: number; fromStore: number; fromLockfile: boolean; skipped: { name: string; reason: string }[]; scripts: string[]; ms: number }>;
  fetch(port: number, input?: string | URL | Request, init?: RequestInit): Promise<Response>;
  ports(): number[];
  importGitHub(source: string, options?: { ref?: string; path?: string; into?: string; token?: string }): Promise<{ owner: string; repo: string; ref: string; commit: string; files: number; fetched: number; fromStore: number; skipped: { path: string; reason: string }[]; bytes: number; ms: number }>;
  snapshot(): unknown;
  restore(data: unknown): void;
  readonly options: Readonly<{ coep: string; forwardPreviewErrors: boolean | "exceptions-only"; apiKey: string | null }>;
}

export declare class WebContainer {
  readonly fs: FileSystemAPI;
  readonly holospace: HolospaceExtras;
  spawn(command: string, args: string[], options?: SpawnOptions): Promise<WebContainerProcess>;
  spawn(command: string, options?: SpawnOptions): Promise<WebContainerProcess>;
  export(path: string, options?: { format: "json"; includes?: string[]; excludes?: string[] }): Promise<FileSystemTree>;
  export(path: string): Promise<FileSystemTree>;
  export(path: string, options: ExportOptions): Promise<Uint8Array>;
  on(event: "port", listener: PortListener): Unsubscribe;
  on(event: "server-ready", listener: ServerReadyListener): Unsubscribe;
  on(event: "preview-message", listener: PreviewMessageListener): Unsubscribe;
  on(event: "error", listener: ErrorListener): Unsubscribe;
  on(event: "xdg-open", listener: OpenListener): Unsubscribe;
  on(event: "code", listener: CodeListener): Unsubscribe;
  mount(snapshotOrTree: FileSystemTree | Uint8Array | ArrayBuffer, options?: LoadFilesOptions): Promise<void>;
  setPreviewScript(scriptSrc: string, options?: PreviewScriptOptions): Promise<void>;
  get path(): string;
  get workdir(): string;
  teardown(): void;
  static boot(options?: BootOptions): Promise<WebContainer>;
}

export declare const auth: AuthAPI;
export declare function configureAPIKey(key: string): void;
export declare function reloadPreview(preview: HTMLIFrameElement, hardRefreshTimeout?: number): Promise<void>;
export declare function isPreviewMessage(data: any): data is PreviewMessage;
export declare function glob(pattern: string, path: string): boolean;

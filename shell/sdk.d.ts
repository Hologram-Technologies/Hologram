// @holospace/sdk's types: @stackblitz/sdk 1.11.1's public surface (test/types/compat-sdk.ts holds them to its own).
export type ProjectTemplate = "angular-cli" | "create-react-app" | "html" | "javascript" | "node" | "polymer" | "typescript" | "vue";
export interface ProjectFiles { [path: string]: string }
export interface ProjectDependencies { [name: string]: string }
export interface ProjectSettings { compile?: { trigger?: "auto" | "keystroke" | "save" | string; action?: "hmr" | "refresh" | string; clearConsole?: boolean } }
export interface Project {
  title: string;
  description?: string;
  template: ProjectTemplate;
  files: ProjectFiles;
  dependencies?: ProjectDependencies;
  settings?: ProjectSettings;
  tags?: string[];
}
export type OpenFileOption = string | string[];
export type UiSidebarView = "default" | "project" | "search" | "ports" | "settings";
export type UiThemeOption = "default" | "light" | "dark";
export type UiViewOption = "default" | "editor" | "preview";
export interface ProjectOptions {
  clickToLoad?: boolean;
  devToolsHeight?: number;
  forceEmbedLayout?: boolean;
  hideDevTools?: boolean;
  hideExplorer?: boolean;
  openFile?: OpenFileOption;
  /** The holospace whose project.html runs the project; the one that served the SDK by default. */
  origin?: string;
  organization?: { provider: "github"; name: string };
  showSidebar?: boolean;
  sidebarView?: UiSidebarView;
  startScript?: string;
  terminalHeight?: number;
  theme?: UiThemeOption;
  view?: UiViewOption;
  /** Holospace's own: the preview zones a project's servers are drawn from, tried in order (the pinned default if none). */
  previewZones?: string[];
}
export interface OpenOptions extends ProjectOptions { newWindow?: boolean; zenMode?: boolean }
export interface EmbedOptions extends ProjectOptions { height?: number | string; width?: number | string; hideNavigation?: boolean; crossOriginIsolated?: boolean }
export interface FsDiff { create: { [path: string]: string }; destroy: string[] }

export declare class VM {
  constructor(port: MessagePort, config: { previewOrigin?: string | null });
  applyFsDiff(diff: FsDiff): Promise<null>;
  getDependencies(): Promise<ProjectDependencies | null>;
  getFsSnapshot(): Promise<ProjectFiles | null>;
  editor: {
    openFile: (path: OpenFileOption) => Promise<null>;
    setCurrentFile: (path: string) => Promise<null>;
    setTheme: (theme: UiThemeOption) => Promise<null>;
    setView: (view: UiViewOption) => Promise<null>;
    showSidebar: (visible?: boolean) => Promise<null>;
  };
  preview: { origin: string | null; getUrl: () => Promise<string | null>; setUrl: (path?: string) => Promise<null> };
}

export declare function connect(frameEl: HTMLIFrameElement): Promise<VM>;
export declare function openProject(project: Project, options?: OpenOptions): void;
/** Refused (sdk.projectid): a project id names a project on StackBlitz's servers, and Holospace keeps none. */
export declare function openProjectId(projectId: string, options?: OpenOptions): void;
export declare function openGithubProject(repoSlug: string, options?: OpenOptions): void;
export declare function embedProject(elementOrId: string | HTMLElement, project: Project, options?: EmbedOptions): Promise<VM>;
/** Refused (sdk.projectid), as openProjectId. */
export declare function embedProjectId(elementOrId: string | HTMLElement, projectId: string, options?: EmbedOptions): Promise<VM>;
export declare function embedGithubProject(elementOrId: string | HTMLElement, repoSlug: string, options?: EmbedOptions): Promise<VM>;

export declare const PROTOCOL: "holospace-sdk/1";
export declare const CONNECT_INTERVAL: number;
export declare const CONNECT_MAX_ATTEMPTS: number;
export declare const DEFAULT_FRAME_HEIGHT: number;
export declare const DEFAULT_ORIGIN: string;
export declare const PROJECT_TEMPLATES: readonly ProjectTemplate[];
export declare const UI_SIDEBAR_VIEWS: readonly ["project", "search", "ports", "settings"];
export declare const UI_THEMES: readonly ["light", "dark"];
export declare const UI_VIEWS: readonly ["editor", "preview"];
export declare function projectUrl(route?: { github?: string }, options?: EmbedOptions & OpenOptions, how?: { embed?: boolean }): string;
export declare function encodeProject(project: Project): string;
export declare function decodeProject(text: string): Project;

declare const HolospaceSDK: {
  connect: typeof connect;
  embedGithubProject: typeof embedGithubProject;
  embedProject: typeof embedProject;
  embedProjectId: typeof embedProjectId;
  openGithubProject: typeof openGithubProject;
  openProject: typeof openProject;
  openProjectId: typeof openProjectId;
};
export default HolospaceSDK;

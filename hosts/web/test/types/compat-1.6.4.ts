// @holospace/api against @webcontainer/api 1.6.4's own published types (vendored beside this file, MIT, its LICENSE kept).
import * as WC from "./webcontainer-api-1.6.4/dist/index.js";
import * as HS from "../../api.js";

// Every public member of WebContainers' WebContainer is met by ours. (Its class has private members, which TypeScript
// compares by name, so no other class is assignable to it; keyof takes the public members only.)
type Public<T> = { [K in keyof T]: T[K] };
declare const ours: HS.WebContainer;
export const instance: Public<WC.WebContainer> = ours;
export const boot: (options?: WC.BootOptions) => Promise<Public<WC.WebContainer>> = HS.WebContainer.boot;
export const configureAPIKey: typeof WC.configureAPIKey = HS.configureAPIKey;
export const auth: WC.AuthAPI = HS.auth;
export const reloadPreview: typeof WC.reloadPreview = HS.reloadPreview;
export const isPreviewMessage: (data: any) => boolean = HS.isPreviewMessage;
export const types: [WC.PreviewMessageType.ConsoleError, WC.PreviewMessageType.UncaughtException] = [HS.PreviewMessageType.ConsoleError as string as WC.PreviewMessageType.ConsoleError, HS.PreviewMessageType.UncaughtException as string as WC.PreviewMessageType.UncaughtException];
// What a WebContainers page hands the API is taken by ours.
export const tree: HS.FileSystemTree = {} as WC.FileSystemTree;
export const spawnOptions: HS.SpawnOptions = {} as WC.SpawnOptions;
export const process: WC.WebContainerProcess = {} as HS.WebContainerProcess;
export const fsApi: WC.FileSystemAPI = {} as HS.FileSystemAPI;

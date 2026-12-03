// @holospace/sdk against @stackblitz/sdk 1.11.1's own published types (vendored beside this file, MIT, its LICENSE kept):
// a page written for StackBlitz's SDK compiles against ours unchanged, and what ours gives is what it expects.
import StackBlitzSDK from "./stackblitz-sdk-1.11.1/types/index.js";
import type { Project as SBProject, EmbedOptions as SBEmbed, OpenOptions as SBOpen, VM as SBVM, FsDiff as SBDiff } from "./stackblitz-sdk-1.11.1/types/index.js";
import HolospaceSDK, * as HS from "../../sdk.js";

// Its VM class has a private member, which TypeScript compares by name; its public members are what a page uses.
type Public<T> = { [K in keyof T]: T[K] };
declare const ours: HS.VM;
export const vm: Public<SBVM> = ours;

// Each function takes what StackBlitz's takes, and gives what its callers expect.
type Sdk = typeof StackBlitzSDK;
export const sdk: { [K in keyof Sdk]: (...args: Parameters<Sdk[K]>) => ReturnType<Sdk[K]> extends Promise<SBVM> ? Promise<Public<SBVM>> : ReturnType<Sdk[K]> } = HolospaceSDK;

// What a StackBlitz page hands the SDK is taken by ours.
export const project: HS.Project = {} as SBProject;
export const embed: HS.EmbedOptions = {} as SBEmbed;
export const open: HS.OpenOptions = {} as SBOpen;
export const diff: HS.FsDiff = {} as SBDiff;

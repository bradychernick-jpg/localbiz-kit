import type { ContactField, Hours, SpecialHours, Clock } from './index.js';

export declare function enhanceContactForm(
  form: HTMLFormElement,
  options?: {
    fields?: ContactField[];
    fetch?: typeof fetch;
    onSuccess?: (form: HTMLFormElement) => void;
    onError?: (error: unknown, form: HTMLFormElement) => void;
  },
): () => void;
export declare function enhanceAllContactForms(root?: ParentNode, options?: Parameters<typeof enhanceContactForm>[1]): () => void;

export declare function mountOpenStatus(
  el: HTMLElement,
  options: {
    hours: Hours;
    timeZone: string;
    specialHours?: SpecialHours[];
    clock?: Clock;
    /** How often to refresh, in ms. 0 turns refreshing off. Default 60000. */
    refreshMs?: number;
    now?: () => Date;
  },
): () => void;
export declare function mountAllOpenStatus(root?: ParentNode): () => void;

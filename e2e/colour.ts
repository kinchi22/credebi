import { type Locator } from '@playwright/test';

type Coloured = {
  readonly ownerDocument: {
    readonly defaultView: { getComputedStyle: (element: Coloured) => { readonly color: string; readonly backgroundColor: string } } | null;
  };
};

export const backgroundOf = (element: Locator): Promise<string> =>
  element.evaluate((each: Coloured) => each.ownerDocument.defaultView?.getComputedStyle(each).backgroundColor ?? '');

export const colourOf = (element: Locator): Promise<string> =>
  element.evaluate((each: Coloured) => each.ownerDocument.defaultView?.getComputedStyle(each).color ?? '');

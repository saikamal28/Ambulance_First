import React, { useState } from 'react';

type Page = React.ComponentType<any>;

/**
 * A page from a module with named exports, loaded when it is first shown or earlier with `preload()`.
 * A page that is already here renders at once: React.lazy alone would show the loading text first, and React
 * keeps that on screen for about 0.3 seconds.
 */
export function lazyPage<TModule, TKey extends keyof TModule>(load: () => Promise<TModule>, exportName: TKey) {
  let ready: Page | null = null;
  const fetchPage = async () => {
    ready = (await load())[exportName] as Page;
    return { default: ready };
  };
  const Later = React.lazy(fetchPage);
  const LazyPage = (props: Record<string, unknown>) => {
    const [Shown] = useState<Page>(() => ready ?? Later); // the same one for as long as it is mounted
    return <Shown {...props} />;
  };
  return Object.assign(LazyPage, {
    preload: () => void fetchPage().catch(() => undefined), // tried again when opened
  });
}

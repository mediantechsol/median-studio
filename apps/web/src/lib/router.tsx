import { useCallback, useEffect, useState } from "react";

export interface Route {
  path: string;
}

const currentPath = (): string => window.location.pathname.replace(/\/+$/, "") || "/";

/** Minimal history router: the app has four routes, a dependency is not worth it. */
export function useRoute(): { path: string; navigate: (to: string) => void } {
  const [path, setPath] = useState<string>(currentPath);

  useEffect(() => {
    const onPop = (): void => setPath(currentPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === currentPath()) return;
    window.history.pushState({}, "", to);
    setPath(currentPath());
    window.scrollTo({ top: 0 });
  }, []);

  return { path, navigate };
}

import { useLayoutEffect, useRef } from "react";
import { NavigationHistory, type NavigationView } from "./navigation-history";

export function useNavigationHistory(
  route: NavigationView,
  restore: (route: NavigationView) => void,
) {
  const callback = useRef(restore);
  callback.current = restore;
  const manager = useRef<NavigationHistory | null>(null);
  useLayoutEffect(() => {
    manager.current ??= new NavigationHistory(route, (target) =>
      callback.current(target),
    );
    manager.current.start();
    return () => manager.current?.stop();
  }, []);
  useLayoutEffect(() => {
    manager.current?.record(route);
  });
}

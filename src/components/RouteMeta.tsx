import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { metaForPath } from "@/lib/routeMeta";

/** Keeps document.title and the meta description in step with the current route. */
export default function RouteMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    const { title, description } = metaForPath(pathname);
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [pathname]);
  return null;
}

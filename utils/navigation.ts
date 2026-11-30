import { router, type Href } from "expo-router";

/** Pop a pushed screen. If this is already the first screen, open the fallback. */
export function closeScreen(fallback: Href = "/") {
  if (router.canDismiss()) {
    router.dismiss();
    return;
  }
  router.replace(fallback);
}

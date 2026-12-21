import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

export function useCopyToClipboard() {
  const resetTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const {
    mutate,
    isPending: isCopying,
    isSuccess: copied,
    isError: copyFailed,
    reset,
  } = useMutation({
    mutationFn: (text: string) => navigator.clipboard.writeText(text),
    gcTime: 0,
  });

  useEffect(() => () => clearTimeout(resetTimeout.current), []);

  function copy(text: string, onError?: () => void) {
    clearTimeout(resetTimeout.current);
    mutate(text, {
      // Per-call callbacks stop with the component, so unmounting cannot start another timer.
      onSuccess: () => {
        resetTimeout.current = setTimeout(reset, 1_000);
      },
      onError,
    });
  }

  return { copy, isCopying, copied, copyFailed };
}

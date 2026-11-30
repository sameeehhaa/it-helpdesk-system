import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { toApiError, type ApiError } from '../api/errors';

interface FetchState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
}

function sameDeps(a: DependencyList, b: DependencyList) {
  return a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
}

/**
 * Load data on mount and whenever ``deps`` change. Responses from superseded
 * requests are ignored, so fast filter changes never show stale results.
 * Previous data is kept while reloading so lists don't flash empty.
 */
export function useFetch<T>(fetcher: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<FetchState<T>>({ data: null, error: null, loading: true });
  const [trackedDeps, setTrackedDeps] = useState<DependencyList>(deps);
  const requestId = useRef(0);
  const fetcherRef = useRef(fetcher);

  // Mark as loading in the same render the inputs change (no effect round-trip).
  if (!sameDeps(trackedDeps, deps)) {
    setTrackedDeps(deps);
    setState((current) => ({ ...current, loading: true, error: null }));
  }

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const start = useCallback(() => {
    const id = ++requestId.current;
    fetcherRef.current().then(
      (data) => {
        if (id === requestId.current) setState({ data, error: null, loading: false });
      },
      (error: unknown) => {
        if (id === requestId.current) {
          setState((current) => ({ ...current, error: toApiError(error), loading: false }));
        }
      },
    );
  }, []);

  useEffect(() => {
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller controls refetch via deps
  }, deps);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: true, error: null }));
    start();
  }, [start]);

  const setData = useCallback((updater: T | ((current: T | null) => T)) => {
    setState((current) => ({
      ...current,
      data: typeof updater === 'function' ? (updater as (c: T | null) => T)(current.data) : updater,
    }));
  }, []);

  return { ...state, reload, setData };
}

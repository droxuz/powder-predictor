"use client";

import { useEffect, useState } from "react";

type State<T> = { data: T | null; error: string | null; loading: boolean };

/** Fetches one of our `{ success, data, message }` API routes. */
export function useApi<T>(url: string | null): State<T> {
    const [state, setState] = useState<State<T>>({ data: null, error: null, loading: true });

    useEffect(() => {
        if (!url) return;
        let live = true;
        fetch(url)
            .then((r) => r.json())
            .then((json) => {
                if (!live) return;
                setState(json.success
                    ? { data: json.data, error: null, loading: false }
                    : { data: null, error: json.message ?? "Request failed", loading: false });
            })
            .catch(() => live && setState({ data: null, error: "Couldn't reach the server", loading: false }));
        return () => { live = false; };
    }, [url]);

    return state;
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { type Member, send } from "@/lib/send";

/** The signed-in member. `member` is undefined until the first answer, then null when signed out. */
export function useMember() {
    const [member, setMember] = useState<Member | null | undefined>(undefined);
    const refresh = useCallback(
        () => send<Member | null>("/api/session").then(setMember, () => setMember(null)),
        [],
    );
    useEffect(() => { void refresh(); }, [refresh]);
    return { member, refresh };
}

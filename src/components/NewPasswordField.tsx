"use client";

import { useId, useState } from "react";
import { field } from "@/components/form";
import { PASSWORD_ERROR, PASSWORD_PATTERN, PASSWORD_RULES } from "@/lib/validation";

/** Input for a password being created, with each requirement ticked off as it is met. */
export default function NewPasswordField({ label }: { label: string }) {
    const id = useId();
    const [value, setValue] = useState("");

    // No maxLength: it would cut a pasted password short without saying so.
    return (
        <div>
            <label className="block font-bold">
                {label}
                <input
                    name="password"
                    type="password"
                    required
                    pattern={PASSWORD_PATTERN}
                    title={PASSWORD_ERROR}
                    autoComplete="new-password"
                    aria-describedby={id}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    className={field}
                />
            </label>
            <ul id={id} className="mt-3 grid gap-x-4 gap-y-2 text-sm font-semibold sm:grid-cols-2">
                {PASSWORD_RULES.map((rule) => {
                    const met = rule.test.test(value);
                    return (
                        <li key={rule.label} className={`flex items-center gap-2 ${met ? "text-pine" : "text-ink/60"}`}>
                            <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border-2 text-xs font-extrabold ${met ? "border-pine bg-pine text-white" : "border-ink/25"}`}>
                                {met && "✓"}
                            </span>
                            {rule.label}
                            <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

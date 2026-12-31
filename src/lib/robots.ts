type Rule = { allow: boolean; path: string };

/** True if a robots.txt lets the named agent fetch `path`. The longest matching rule wins, and Allow wins a tie. */
export function robotsAllow(robotsTxt: string, agent: string, path: string): boolean {
    const groups: { agents: string[]; rules: Rule[] }[] = [];
    let inAgents = false;
    for (const line of robotsTxt.split(/\r?\n/)) {
        const [, key, value] = line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
        if (/^user-agent$/i.test(key)) {
            if (!inAgents) groups.push({ agents: [], rules: [] });
            groups[groups.length - 1].agents.push(value.toLowerCase());
            inAgents = true;
        } else if (/^(dis)?allow$/i.test(key)) {
            if (value) groups.at(-1)?.rules.push({ allow: /^allow$/i.test(key), path: value });
            inAgents = false;
        }
    }

    const named = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
    const rules = (named.length > 0 ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
    const matches = rules.filter(({ path: p }) => {
        const pattern = p.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\$(?!$)/g, "\\$");
        return new RegExp(`^${pattern}`).test(path);
    });
    matches.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
    return matches[0]?.allow ?? true;
}

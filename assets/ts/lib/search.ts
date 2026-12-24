export interface SearchStrings {
    none: string;
    one: string;
    other: string;
}

export interface SearchResultItem {
    href: string;
    title: string;
    summary: string;
}

export function searchTarget(): HTMLElement | null {
    return (
        document.querySelector<HTMLElement>(".main-inner") ??
        document.querySelector<HTMLElement>("main.home")
    );
}

export function detachChildren(target: HTMLElement): Node[] {
    const detached: Node[] = [];
    while (target.firstChild !== null) {
        detached.push(target.firstChild);
        target.removeChild(target.firstChild);
    }
    return detached;
}

export function searchHeading(
    strings: SearchStrings,
    count: number,
    term: string,
): HTMLHeadingElement {
    const title = document.createElement("h1");
    title.id = "search-results";
    title.className = "list-title";

    // This is an overly simple pluralization scheme, kept for compatibility
    // with the theme's translation strings.
    if (count === 0) {
        title.textContent = strings.none.replace("{}", term);
    } else if (count === 1) {
        title.textContent = strings.one.replace("{}", term);
    } else {
        title.textContent = strings.other.replace("{}", term).replace("13579", String(count));
    }
    return title;
}

export function appendSearchResult(
    target: HTMLElement,
    template: HTMLTemplateElement,
    item: SearchResultItem,
): void {
    const element = template.content.cloneNode(true);
    if (!(element instanceof DocumentFragment)) {
        return;
    }
    const titleLink = element.querySelector<HTMLAnchorElement>(".summary-title-link");
    const readMore = element.querySelector<HTMLAnchorElement>(".read-more-link");
    const summary = element.querySelector<HTMLElement>(".summary");
    if (titleLink === null || readMore === null || summary === null) {
        return;
    }
    titleLink.href = item.href;
    readMore.href = item.href;
    titleLink.textContent = item.title;
    summary.textContent = item.summary;
    target.appendChild(element);
}

// This matches Hugo's own summary logic:
// https://github.com/gohugoio/hugo/blob/b5f39d23b86f9cb83c51da9fe4abb4c19c01c3b7/helpers/content.go#L543
export function truncateToEndOfSentence(text: string, minWords: number): string {
    let result = "";
    let wordCount = 0;
    const regexp = /(\S+)(\s*)/g;
    let match = regexp.exec(text);
    while (match !== null) {
        wordCount += 1;
        if (wordCount <= minWords) {
            result += match[0];
        } else {
            const word = match[1] ?? "";
            const whitespace = match[2] ?? "";
            const char1 = word[word.length - 1] ?? "";
            const char2 = whitespace[0] ?? "";
            if (/[.?!"]/.test(char1) || char2 === "\n") {
                result += word;
                break;
            }
            result += match[0];
        }
        match = regexp.exec(text);
    }
    return result;
}

/** Close the responsive navigation after a result replaces the page content. */
export function closeSearchNavigation(): void {
    const label = document.querySelector<HTMLElement>(".nav-toggle");
    if (label === null || !label.classList.contains("open")) {
        return;
    }
    const targetId = label.getAttribute("for");
    if (targetId !== null) {
        document.getElementById(targetId)?.click();
    }
}

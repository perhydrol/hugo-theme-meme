// Leading and trailing throttle retained from the original main.js helper.
// https://www.30secondsofcode.org/js/s/throttle/

export const delayTime = 420;

export function throttle<This, Args extends unknown[]>(
    fn: (this: This, ...args: Args) => void,
    wait: number,
): (this: This, ...args: Args) => void {
    let inThrottle = false;
    let lastFn: ReturnType<typeof setTimeout> | undefined;
    let lastTime = 0;

    return function (this: This, ...args: Args): void {
        if (!inThrottle) {
            Reflect.apply(fn, this, args);
            lastTime = Date.now();
            inThrottle = true;
            return;
        }

        if (lastFn !== undefined) {
            clearTimeout(lastFn);
        }
        lastFn = setTimeout(() => {
            if (Date.now() - lastTime >= wait) {
                Reflect.apply(fn, this, args);
                lastTime = Date.now();
            }
        }, Math.max(wait - (Date.now() - lastTime), 0));
    };
}

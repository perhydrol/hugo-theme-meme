// Observe which language plugin the search initializer passes to Lunr's builder.
// This replaces assertions on minified variable names with runtime evidence.

export const observeLunr = String.raw`
(() => {
    const state = { calls: 0, plugins: [] };
    Object.defineProperty(window, "__memeLunrObserver", {
        value: state,
        configurable: false,
    });
    let stored;
    Object.defineProperty(window, "lunr", {
        configurable: true,
        get() {
            return stored;
        },
        set(value) {
            stored = new Proxy(value, {
                apply(target, thisArg, args) {
                    state.calls += 1;
                    const configure = args[0];
                    if (typeof configure !== "function") {
                        return Reflect.apply(target, thisArg, args);
                    }
                    const observed = function (...inner) {
                        const builder = this;
                        const originalUse = builder.use;
                        builder.use = function (plugin) {
                            state.plugins.push(plugin);
                            return originalUse.call(this, plugin);
                        };
                        try {
                            return configure.apply(this, inner);
                        } finally {
                            builder.use = originalUse;
                        }
                    };
                    return Reflect.apply(target, thisArg, [observed, ...args.slice(1)]);
                },
            });
        },
    });
})();
`;

/** Court: a tiny, project-owned component runtime. No dependencies or JSX compiler. */
const TEXT = Symbol('text');
const RAW = Symbol('existing-dom');
let current = null;

export function h(type, props, ...children) {
  const flat = children.flat(Infinity).filter((x) => x != null && x !== false && x !== true);
  return { type, props: { ...props, children: flat }, key: props?.key ?? null };
}
function normalize(value) {
  if (value == null || typeof value === 'boolean')
    return { type: TEXT, props: { value: '' }, key: null };
  if (typeof value === 'string' || typeof value === 'number')
    return { type: TEXT, props: { value: String(value) }, key: null };
  if (typeof Node !== 'undefined' && value instanceof Node)
    return { type: RAW, props: { node: value }, key: null };
  if (Array.isArray(value))
    throw new Error(
      'Return one root element from a component. Wrap arrays in h("div", null, ...items).'
    );
  return value;
}
function setProp(node, key, old, value) {
  if (key === 'children' || key === 'key') return;
  if (key === 'ref') {
    if (old && old !== value) old.current = null;
    if (value) value.current = node;
    return;
  }
  if (/^on[A-Z]/.test(key)) {
    const event = key.slice(2).toLowerCase();
    if (old) node.removeEventListener(event, old);
    if (value) node.addEventListener(event, value);
    return;
  }
  if (key === 'style' && (typeof old === 'object' || typeof value === 'object')) {
    for (const k of new Set([...Object.keys(old || {}), ...Object.keys(value || {})])) {
      if (k.startsWith('--')) node.style.setProperty(k, value?.[k] ?? '');
      else node.style[k] = value?.[k] ?? '';
    }
    return;
  }
  if (key === 'className') key = 'class';
  if (key === 'htmlFor') key = 'for';
  if (
    [
      'value',
      'checked',
      'disabled',
      'selected',
      'hidden',
      'multiple',
      'required',
      'readOnly',
    ].includes(key)
  ) {
    const next = key === 'value' ? (value ?? '') : Boolean(value);
    if (node[key] !== next) node[key] = next;
    return;
  }
  if (value == null || (value === false && !key.startsWith('aria-'))) node.removeAttribute(key);
  else node.setAttribute(key, String(value));
}
function dispose(fiber) {
  if (!fiber) return;
  fiber.alive = false;
  for (const hook of fiber.hooks || []) if (hook.cleanup) hook.cleanup();
  if (fiber.props?.ref) fiber.props.ref.current = null;
  if (fiber.child) dispose(fiber.child);
  for (const child of fiber.children || []) dispose(child);
}
function patch(parent, old, input, root) {
  const v = normalize(input);
  if (
    old &&
    (old.type !== v.type || old.key !== v.key || (v.type === RAW && old.dom !== v.props.node))
  ) {
    const fresh = patch(parent, null, v, root);
    parent.replaceChild(fresh.dom, old.dom);
    dispose(old);
    return fresh;
  }
  const f = old || { type: v.type, key: v.key, hooks: [], children: [], root, alive: true };
  const previous = f.props || {};
  f.props = v.props;
  if (typeof v.type === 'function') {
    const saved = current;
    current = f;
    f.cursor = 0;
    let result;
    try {
      result = v.type(v.props);
    } finally {
      current = saved;
    }
    f.child = patch(parent, f.child, result, root);
    f.dom = f.child.dom;
    return f;
  }
  if (v.type === RAW) {
    f.dom = v.props.node;
    return f;
  }
  if (v.type === TEXT) {
    if (!f.dom) f.dom = document.createTextNode(v.props.value);
    else if (f.dom.nodeValue !== v.props.value) f.dom.nodeValue = v.props.value;
    return f;
  }
  if (!f.dom) f.dom = document.createElement(v.type);
  for (const key of new Set([...Object.keys(previous), ...Object.keys(v.props)])) {
    if (key !== 'value' && previous[key] !== v.props[key])
      setProp(f.dom, key, previous[key], v.props[key]);
  }
  const unused = new Set(f.children),
    keyed = new Map();
  for (const child of f.children) if (child.key != null) keyed.set(child.key, child);
  const next = [],
    seen = new Set();
  for (const [index, child] of (v.props.children || []).entries()) {
    const n = normalize(child);
    if (n.key != null) {
      if (seen.has(n.key)) throw Error('Duplicate component key: ' + n.key);
      seen.add(n.key);
    }
    const match =
      n.key != null ? keyed.get(n.key) : f.children[index]?.key == null ? f.children[index] : null;
    const candidate = unused.has(match) ? match : null;
    unused.delete(candidate);
    const updated = patch(f.dom, candidate, n, root);
    const at = f.dom.childNodes[index];
    if (at !== updated.dom) f.dom.insertBefore(updated.dom, at || null);
    next.push(updated);
  }
  for (const child of unused) {
    dispose(child);
    child.dom.remove();
  }
  f.children = next;
  if ('value' in v.props) setProp(f.dom, 'value', previous.value, v.props.value);
  return f;
}
export function createRoot(container) {
  if (!container) throw Error('A root container is required.');
  const root = {
    fiber: null,
    view: null,
    queued: false,
    effects: [],
    mounted: true,
    render(view) {
      if (!this.mounted) throw Error('This root was unmounted.');
      this.view = view;
      this.fiber = patch(container, this.fiber, view, this);
      if (this.fiber.dom.parentNode !== container) container.append(this.fiber.dom);
      const effects = this.effects.splice(0);
      for (const run of effects) run();
    },
    schedule() {
      if (this.queued || !this.mounted) return;
      this.queued = true;
      queueMicrotask(() => {
        this.queued = false;
        if (this.mounted) this.render(this.view);
      });
    },
    unmount() {
      dispose(this.fiber);
      this.mounted = false;
      this.fiber?.dom.remove();
      this.effects = [];
    },
  };
  return root;
}
function owner() {
  if (!current) throw Error('Hooks must be called inside a component.');
  return current;
}
export function useState(initial) {
  const f = owner(),
    index = f.cursor++;
  if (!f.hooks[index]) {
    const hook = { value: typeof initial === 'function' ? initial() : initial };
    hook.set = (next) => {
      if (!f.alive) return;
      const value = typeof next === 'function' ? next(hook.value) : next;
      if (!Object.is(value, hook.value)) {
        hook.value = value;
        f.root.schedule();
      }
    };
    f.hooks[index] = hook;
  }
  const hook = f.hooks[index];
  return [hook.value, hook.set];
}
export function useRef(initial = null) {
  const f = owner(),
    index = f.cursor++;
  return (f.hooks[index] ||= { current: initial });
}
const changed = (a, b) =>
  !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
export function useEffect(effect, deps) {
  const f = owner(),
    index = f.cursor++,
    hook = (f.hooks[index] ||= {});
  if (!changed(hook.deps, deps)) return;
  hook.deps = deps?.slice();
  f.root.effects.push(() => {
    if (!f.alive) return;
    hook.cleanup?.();
    const cleanup = effect();
    hook.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
  });
}
export function useMemo(factory, deps) {
  const f = owner(),
    index = f.cursor++,
    hook = (f.hooks[index] ||= {});
  if (changed(hook.deps, deps)) {
    hook.value = factory();
    hook.deps = deps?.slice();
  }
  return hook.value;
}
/** Static component output for existing imperative court/data code. No hooks here. */
export function element(Component, props = {}) {
  const host = document.createElement('div');
  const root = createRoot(host);
  root.render(h(Component, props, ...(props.children || [])));
  return host.firstChild;
}

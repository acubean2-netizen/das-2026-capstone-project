export class Router {
  constructor() {
    this.routes = [];
  }

  add(method, path, ...handlers) {
    const normalizedMethod = method.toUpperCase();
    const handler = handlers.pop();
    if (typeof handler !== 'function' || handlers.some((middleware) => typeof middleware !== 'function')) {
      throw new TypeError('Routes require a handler and optional middleware functions');
    }
    const paramNames = [];
    const pattern = path
      .split('/')
      .map((segment) => {
        const colonMatch = /^:([A-Za-z_][A-Za-z0-9_]*)$/.exec(segment);
        if (colonMatch) {
          paramNames.push(colonMatch[1]);
          return '([^/]+)';
        }
        return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    this.routes.push({
      method: normalizedMethod,
      path,
      pattern: new RegExp(`^${pattern}$`),
      paramNames,
      middleware: handlers,
      handler,
    });
    return this;
  }

  get(path, ...handlers) {
    return this.add('GET', path, ...handlers);
  }

  post(path, ...handlers) {
    return this.add('POST', path, ...handlers);
  }

  put(path, ...handlers) {
    return this.add('PUT', path, ...handlers);
  }

  patch(path, ...handlers) {
    return this.add('PATCH', path, ...handlers);
  }

  delete(path, ...handlers) {
    return this.add('DELETE', path, ...handlers);
  }

  match(method, path) {
    const normalizedMethod = method.toUpperCase();
    for (const route of this.routes) {
      if (route.method !== normalizedMethod) continue;
      const match = route.pattern.exec(path);
      if (!match) continue;
      const params = {};
      route.paramNames.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1]);
      });
      return { params, handler: route.handler, route };
    }
    return undefined;
  }

  async handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const matched = this.match(req.method || 'GET', url.pathname);
    if (!matched) return false;
    for (const middleware of matched.route.middleware) {
      await middleware(req, matched.params);
    }
    await matched.handler(req, res, matched.params);
    return true;
  }
}

export function createRouter() {
  return new Router();
}

export default Router;

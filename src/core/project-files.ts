import path from 'node:path';
import fs from 'fs-extra';

// Only inspect known source trees. Never follow links or open application files.
export const sourceGroups = {
  pages: ['src/views', 'src/pages', 'src/features', 'src/app', 'app', 'pages', 'views', 'features'],
  components: ['src/components', 'components', 'src/layouts', 'layouts'],
  routes: ['src/router', 'src/routes', 'router', 'routes'],
  stores: ['src/stores', 'src/store', 'stores', 'store'],
  requests: ['src/api', 'src/services', 'src/request', 'api', 'services'],
  shared: ['src/hooks', 'src/composables', 'src/utils', 'src/lib', 'lib', 'composables'],
  styles: ['src/styles', 'styles', 'src/assets/styles'],
  tests: ['tests', 'test', 'e2e', 'cypress', 'src/__tests__'],
};

export function projectFiles(root: string) {
  const isDir = (relative: string) => {
    let current = root;
    return relative.split('/').every((part) => {
      current = path.join(current, part);
      return fs.lstatSync(current, { throwIfNoEntry: false })?.isDirectory();
    });
  };
  const directories = Object.values(sourceGroups).flat().filter(isDir);
  function files(stems: string[]) {
    return stems.flatMap((stem) => {
      const dir = path.posix.dirname(stem);
      if (dir !== '.' && !isDir(dir)) return [];
      return ['ts', 'tsx', 'js', 'jsx', 'vue', 'mjs', 'cjs']
        .map((ext) => stem + '.' + ext)
        .filter((file) => fs.lstatSync(path.join(root, file), { throwIfNoEntry: false })?.isFile());
    });
  }
  const entrypoints = files([
    'src/main',
    'src/index',
    'src/App',
    'main',
    'app',
    'app/layout',
    'src/app/layout',
    'app/page',
    'src/app/page',
    'pages/_app',
    'src/pages/_app',
    'pages/index',
    'src/pages/index',
  ]);
  const routeFiles = files([
    'src/router',
    'src/routes',
    'src/router/index',
    'src/routes/index',
    'router/index',
    'routes/index',
  ]);
  const requestFiles = files([
    'src/request',
    'src/http',
    'src/api/index',
    'src/services/index',
    ...['src/utils', 'src/lib', 'lib', 'src/api', 'src/services', 'src/request'].flatMap((dir) =>
      ['request', 'http', 'client', 'axios'].map((file) => dir + '/' + file),
    ),
  ]);
  const configs = files([
    'vite.config',
    'webpack.config',
    'rspack.config',
    'next.config',
    'nuxt.config',
    'vitest.config',
    'jest.config',
    'playwright.config',
    'cypress.config',
    'tailwind.config',
    'uno.config',
  ]);
  // Limit directory reads and examples, including in very large applications.
  function samples(bases: string[]) {
    const queue = bases.filter((dir) => directories.includes(dir));
    const result: string[] = [];
    for (let index = 0; index < queue.length && index < 16 && result.length < 4; index++) {
      const dir = queue[index];
      const entries = fs
        .readdirSync(path.join(root, dir), { withFileTypes: true })
        .filter(
          (entry) => /^[\p{L}\p{N}_()[\].@-]+$/u.test(entry.name) && !entry.name.startsWith('.'),
        )
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      for (const entry of entries) {
        const name = entry.name;
        if (
          /^(node_modules|dist|coverage|build|vendor|generated|secrets?|credentials?)(\.|$)/i.test(
            name,
          )
        )
          continue;
        if (entry.isDirectory() && queue.length < 16) queue.push(dir + '/' + name);
        if (
          entry.isFile() &&
          /\.(?:[jt]sx?|vue|s?css|less)$/i.test(name) &&
          !/\.d\.ts$/.test(name)
        ) {
          result.push(dir + '/' + name);
          if (result.length === 4) break;
        }
      }
    }
    return result;
  }

  const examples = Object.fromEntries(
    Object.entries(sourceGroups).map(([group, bases]) => [group, samples(bases)]),
  );
  return { directories, entrypoints, routeFiles, requestFiles, configs, examples };
}

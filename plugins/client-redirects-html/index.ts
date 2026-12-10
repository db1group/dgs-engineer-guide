import {readFile, readdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import clientRedirects from '@docusaurus/plugin-client-redirects';
import type {LoadContext, Plugin} from '@docusaurus/types';

export {validateOptions} from '@docusaurus/plugin-client-redirects';

type RedirectEntry = {from: string | string[]; to: string};
type Options = {redirects?: RedirectEntry[]};

async function flattenHtmlRedirectDirectories(directory: string): Promise<void> {
  const entries = await readdir(directory, {withFileTypes: true});
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const subdirectory = path.join(directory, entry.name);
    if (!entry.name.endsWith('.html')) {
      await flattenHtmlRedirectDirectories(subdirectory);
      continue;
    }
    const content = await readFile(path.join(subdirectory, 'index.html'), 'utf8');
    await rm(subdirectory, {recursive: true});
    await writeFile(subdirectory, content);
  }
}

// Com `trailingSlash: true` as páginas ficam em `<rota>/index.html` e o plugin oficial grava o
// redirect de `<rota>.html` em `<rota>.html/index.html`; o S3 só responde a `<rota>.html` direto
// se o redirect for um arquivo com esse nome.
export default async function pluginClientRedirectsHtml(
  context: LoadContext,
  pluginOptions: unknown,
): Promise<Plugin<any> | null> {
  const options = pluginOptions as Options;
  const official = (await clientRedirects(context, {
    ...options,
    fromExtensions: ['html'],
    redirects: (options.redirects ?? []).map(({from, to}) => ({
      from: [from].flat().map((origin) => `${origin}.html`),
      to,
    })),
  } as never)) as Plugin<any> | null;
  if (!official) {
    return null;
  }
  return {
    ...official,
    name: 'client-redirects-html',
    async postBuild(props) {
      await official.postBuild?.(props);
      await flattenHtmlRedirectDirectories(props.outDir);
    },
  };
}
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';

const IMAGE = 'nginx:1.27-alpine@sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10';
const ROOT = '/usr/share/nginx/html';

type SitePage = {
  /** Path as written in a url, possibly percent-encoded. */
  path: string;
  file: string;
  title: string;
  body: string;
};

const page = (path: string, file: string, title: string, body: string): SitePage => ({ path, file, title, body });

/** A small fixed site, with the kinds of content and urls an evaluation meets. */
export const PAGES: SitePage[] = [
  page('/', 'index.html', 'Home', '<nav><a href="/cursos/">Cursos</a> <a href="/forms.html">Formulário</a></nav>'),
  page('/cursos/', 'cursos/index.html', 'Cursos', '<ul><li>Um</li><li>Dois</li></ul>'),
  page('/forms.html', 'forms.html', 'Formulário', '<form><label for="n">Nome</label><input id="n"></form>'),
  page('/tables.html', 'tables.html', 'Tabela', '<table><caption>Notas</caption><tr><th>A</th></tr><tr><td>1</td></tr></table>'),
  page('/images.html', 'images.html', 'Imagens', '<img src="/missing.png" alt="Em falta">'),
  page('/script.html', 'script.html', 'Dinâmica', '<script>document.body.append("gerado")</script>'),
  page('/dialog.html', 'dialog.html', 'Diálogo', '<script>alert("olá")</script>'),
  page('/p%C3%BAblico.html', 'público.html', 'Público', '<p>Endereço com acentos</p>'),
];

const html = ({ title, body }: SitePage) =>
  `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><title>${title}</title></head>` +
  `<body><h1>${title}</h1>${body}</body></html>`;

export type Site = {
  /** Url of a path of the site. */
  url(path: string): string;
  stop(): Promise<void>;
};

export async function startSite(): Promise<Site> {
  const container: StartedTestContainer = await new GenericContainer(IMAGE)
    .withExposedPorts(80)
    .withCopyContentToContainer(PAGES.map((one) => ({ content: html(one), target: `${ROOT}/${one.file}` })))
    .withWaitStrategy(Wait.forHttp('/', 80))
    .start();
  const origin = `http://${container.getHost()}:${container.getMappedPort(80)}`;

  return {
    url: (path) => `${origin}${path}`,
    stop: async () => {
      await container.stop();
    },
  };
}

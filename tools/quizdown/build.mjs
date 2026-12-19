import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { compileString } from 'sass';
import { compile, preprocess } from 'svelte/compiler';

const sourceCommit = 'fa3587db8d27ab2985042c286aff0c92c04efdab';
const sourceSha256 = '97e0538bbb4a31ff7ee86107ff59597dc7da0e24db45ead8763521d46affee9d';
const builder = dirname(fileURLToPath(import.meta.url));
const dependencies = join(builder, 'node_modules');
const work = await realpath(await mkdtemp(join(tmpdir(), 'quizdown-build-')));
const source = join(work, 'source');
const output = resolve(process.argv[2] ?? join(builder, '../../assets/js/vendor'));
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

try {
  const archive = process.argv[3] ? resolve(process.argv[3]) : join(work, 'source.tar.gz');
  if (!process.argv[3]) {
    execFileSync('curl', ['-q', '-fsSL', '--max-time', '60', '-o', archive,
      `https://codeload.github.com/bonartm/quizdown-js/tar.gz/${sourceCommit}`]);
  }
  if (createHash('sha256').update(await readFile(archive)).digest('hex') !== sourceSha256) {
    throw new Error('Quizdown source SHA-256 mismatch');
  }
  await mkdir(source);
  execFileSync('tar', ['-xzf', archive, '-C', source, '--strip-components=1']);
  execFileSync('patch', ['-p1', '-i', join(builder, 'source.patch')], { cwd: source });

  const styles = {
    style({ content, filename, attributes }) {
      if (attributes.lang !== 'scss') return;
      const { css } = compileString(content, {
        url: pathToFileURL(filename),
        loadPaths: [dependencies],
        charset: false,
      });
      return { code: attributes.global ? `:global {\n${css}\n}` : css };
    },
  };
  const sourceFiles = await readdir(join(source, 'src'), { recursive: true });
  const components = new Map();
  for (const filename of sourceFiles.filter((file) => file.endsWith('.svelte')).sort()) {
    const path = join(source, 'src', filename);
    const input = await readFile(path, 'utf8');
    const processed = await preprocess(input, styles, { filename: path });
    const component = compile(processed.code, {
      filename: relative(source, path),
      css: 'injected',
      compatibility: { componentApi: 4 },
    });
    components.set(path, { contents: component.js.code, loader: 'js', resolveDir: dirname(path) });
  }
  const plugin = {
    name: 'svelte',
    setup(esbuild) {
      esbuild.onLoad({ filter: /\.svelte$/ }, ({ path }) => components.get(path));
    },
  };
  const dompurify = await readJson(join(dependencies, 'dompurify/package.json'));
  const { outputFiles, metafile } = await build({
    stdin: {
      contents: "import quizdown from './src/quizdown.ts'; globalThis.quizdown = quizdown;",
      resolveDir: source,
    },
    absWorkingDir: source,
    nodePaths: [dependencies],
    plugins: [plugin],
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
    tsconfigRaw: { compilerOptions: {} },
    bundle: true,
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
    legalComments: 'eof',
    banner: { js: `/*! Quizdown 0.6.0 | DOMPurify ${dompurify.version} | See quizdown.LICENSE */` },
    metafile: true,
    write: false,
  });
  const stylesheetPackages = ['highlight.js', 'katex'];
  const packages = new Set(await Promise.all(stylesheetPackages.map((name) => realpath(join(dependencies, name)))));
  for (const [input, meta] of Object.entries(Object.values(metafile.outputs)[0].inputs)) {
    const marker = 'node_modules/';
    const index = input.lastIndexOf(marker);
    if (!meta.bytesInOutput || index === -1) continue;
    const start = index + marker.length;
    const parts = input.slice(start).split('/');
    const name = parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
    packages.add(await realpath(resolve(source, input.slice(0, start) + name)));
  }
  const notices = [await readFile(join(source, 'LICENSE'), 'utf8')];
  for (const directory of [...packages].sort()) {
    const manifest = await readJson(join(directory, 'package.json'));
    const { name, version } = manifest;
    const licenses = (await readdir(directory)).filter((file) => /^licen[cs]e(?:\..*)?$/i.test(file)).sort();
    if (!licenses.length) throw new Error(`Missing license for ${name}`);
    const terms = await Promise.all(licenses.map((file) => readFile(join(directory, file), 'utf8')));
    notices.push(`${name} ${version} (${manifest.license})\n\n${terms.join('\n\n')}`);
    console.log(`${name}@${version}`);
  }
  await mkdir(output, { recursive: true });
  await writeFile(join(output, 'quizdown.min.js'), outputFiles[0].contents);
  await writeFile(join(output, 'quizdown.LICENSE'), notices.map((notice) => notice.trim()).join('\n\n') + '\n');
} finally {
  await rm(work, { recursive: true, force: true });
}

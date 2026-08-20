const fs = require('fs');
const path = require('path');

const root = process.cwd();
const outDir = path.join(root, '.understand-anything');
const intermediateDir = path.join(outDir, 'intermediate');
const gitCommitHash = process.argv[2] || 'unknown';

const skipDirs = new Set(['.git', 'node_modules', 'dist', 'build', '.understand-anything']);
const textExts = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.txt', '.html', '.sass', '.scss',
  '.css', '.config', '.yml', '.yaml', '.env'
]);
const assetExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ttf', '.woff', '.woff2']);

function rel(p) {
  return path.relative(root, p).replace(/\\/g, '/');
}

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

function readText(file) {
  try {
    const ext = path.extname(file).toLowerCase();
    if (!textExts.has(ext)) return '';
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function lineCount(text) {
  if (!text) return 0;
  return text.split(/\r?\n/).length;
}

function languageFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.tsx') return 'tsx';
  if (ext === '.ts') return 'typescript';
  if (ext === '.js' || ext === '.jsx') return 'javascript';
  if (ext === '.json') return 'json';
  if (ext === '.md') return 'markdown';
  if (ext === '.txt') return 'text';
  if (ext === '.html') return 'html';
  if (ext === '.sass' || ext === '.scss' || ext === '.css') return 'stylesheet';
  if (assetExts.has(ext)) return 'asset';
  return ext.slice(1) || 'unknown';
}

function categoryFor(file) {
  const r = rel(file);
  const ext = path.extname(file).toLowerCase();
  if (assetExts.has(ext)) return 'data';
  if (ext === '.md' || ext === '.txt') return 'docs';
  if (r.endsWith('package.json') || r.endsWith('tsconfig.json') || r.includes('config') || r.endsWith('.config.js') || r.endsWith('.config.ts')) return 'config';
  if (ext === '.html' || ext === '.sass' || ext === '.scss' || ext === '.css') return 'markup';
  if (ext === '.json' && r.includes('/data/')) return 'data';
  if (ext === '.ts' || ext === '.tsx' || ext === '.js' || ext === '.jsx') return 'code';
  return 'data';
}

function nodeTypeFor(category, file) {
  const r = rel(file);
  if (category === 'config') return 'config';
  if (category === 'docs') return 'document';
  if (r.includes('/routes/')) return 'endpoint';
  return 'file';
}

function prefixFor(type) {
  if (type === 'config') return 'config';
  if (type === 'document') return 'document';
  if (type === 'endpoint') return 'endpoint';
  return 'file';
}

function titleCaseName(file) {
  return path.basename(file).replace(/\.[^.]+$/, '');
}

function summaryFor(file, text, category) {
  const r = rel(file);
  if (r === 'game-server/src/app.ts') return 'Собирает Express-приложение, middleware и HTTP routes backend API.';
  if (r === 'game-server/src/server.ts') return 'Запускает HTTP server и подключает WebSocket слой игры.';
  if (r === 'frontend/src/main.tsx') return 'Точка входа React-приложения, монтирует UI в DOM.';
  if (r === 'frontend/src/App.tsx') return 'Корневой компонент frontend, связывает routing, layouts и игровые экраны.';
  if (r.includes('/store/')) return 'Zustand store для состояния соответствующей игровой области frontend.';
  if (r.includes('/services/')) return 'Сервисный слой backend с бизнес-операциями над игровыми данными.';
  if (r.includes('/controllers/')) return 'HTTP controller, принимающий запросы и вызывающий backend services.';
  if (r.includes('/core/')) return 'Core manager с доменной логикой игровой механики.';
  if (r.includes('/config/')) return 'Конфигурация или загрузчик параметров игровой механики.';
  if (r.includes('/components/')) return 'React UI компонент или связанный стиль игрового интерфейса.';
  if (r.includes('/routes/')) return 'Express route module, публикующий API endpoints.';
  if (category === 'docs') return 'Документация или заметки по механикам и структуре проекта.';
  if (category === 'config') return 'Конфигурационный файл проекта или инструмента.';
  if (category === 'data') return 'Статические данные или visual asset, используемые игрой.';
  if (category === 'markup') return 'Разметка или стили frontend интерфейса.';
  return 'Файл проекта, участвующий в структуре игры.';
}

function resolveImport(fromRel, spec, relSet) {
  if (!spec.startsWith('.')) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  const candidates = [
    base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}.json`,
    `${base}.sass`, `${base}.scss`, `${base}.css`, `${base}/index.ts`, `${base}/index.tsx`,
    `${base}/index.js`
  ];
  return candidates.find(c => relSet.has(c)) || null;
}

function tagsFor(file, text, category) {
  const r = rel(file);
  const tags = new Set([category]);
  if (r.startsWith('frontend/')) tags.add('frontend');
  if (r.startsWith('game-server/')) tags.add('backend');
  if (r.includes('/store/')) tags.add('state');
  if (r.includes('/routes/')) tags.add('routing');
  if (r.includes('/controllers/')) tags.add('controller');
  if (r.includes('/services/')) tags.add('service');
  if (r.includes('/core/')) tags.add('domain');
  if (r.includes('/config/')) tags.add('configuration');
  if (text.includes('create<') || text.includes('create(')) tags.add('zustand');
  if (text.includes('express')) tags.add('express');
  if (text.includes('WebSocket') || text.includes('ws')) tags.add('websocket');
  if (text.includes('React') || r.endsWith('.tsx')) tags.add('react');
  return Array.from(tags);
}

const files = walk(root).sort((a, b) => rel(a).localeCompare(rel(b)));
const relFiles = files.map(rel);
const relSet = new Set(relFiles);
const nodes = [];
const edges = [];
const scanFiles = [];

for (const file of files) {
  const r = rel(file);
  const text = readText(file);
  const category = categoryFor(file);
  const type = nodeTypeFor(category, file);
  const id = `${prefixFor(type)}:${r}`;
  const language = languageFor(file);
  scanFiles.push({ path: r, language, sizeLines: lineCount(text), fileCategory: category });
  nodes.push({
    id,
    type,
    name: titleCaseName(file),
    filePath: r,
    summary: summaryFor(file, text, category),
    tags: tagsFor(file, text, category),
    complexity: lineCount(text) > 220 ? 'complex' : lineCount(text) > 80 ? 'moderate' : 'simple',
    language
  });

  if (text) {
    const importRegex = /(?:import\s+(?:[^'"]+\s+from\s+)?|export\s+[^'"]+\s+from\s+|require\()\s*['"]([^'"]+)['"]/g;
    let match;
    while ((match = importRegex.exec(text))) {
      const targetRel = resolveImport(r, match[1], relSet);
      if (!targetRel) continue;
      const targetFile = path.join(root, targetRel);
      const targetType = nodeTypeFor(categoryFor(targetFile), targetFile);
      edges.push({
        source: id,
        target: `${prefixFor(targetType)}:${targetRel}`,
        type: 'imports',
        weight: 0.7,
        description: `${r} imports ${targetRel}`
      });
    }

    const fnRegex = /(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)|(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]+)\s*[:=]/g;
    while ((match = fnRegex.exec(text))) {
      const name = match[1] || match[2];
      if (!name) continue;
      const fnType = /^[A-Z]/.test(name) && r.endsWith('.tsx') ? 'class' : 'function';
      const childId = `${fnType}:${r}:${name}`;
      nodes.push({
        id: childId,
        type: fnType,
        name,
        filePath: r,
        summary: fnType === 'class' ? `React/component export ${name}.` : `Function or exported callable ${name}.`,
        tags: fnType === 'class' ? ['component'] : ['function'],
        complexity: 'simple',
        language
      });
      edges.push({ source: id, target: childId, type: 'contains', weight: 1.0, description: `${r} contains ${name}` });
    }
  }
}

function idForRel(r) {
  const file = path.join(root, r);
  const type = nodeTypeFor(categoryFor(file), file);
  return `${prefixFor(type)}:${r}`;
}

function addEdge(sourceRel, targetRel, type, description, weight = 0.5) {
  if (!relSet.has(sourceRel) || !relSet.has(targetRel)) return;
  edges.push({ source: idForRel(sourceRel), target: idForRel(targetRel), type, weight, description });
}

for (const r of relFiles) {
  if (r.includes('game-server/src/routes/') && r.endsWith('.ts')) addEdge('game-server/src/app.ts', r, 'routes', 'Express app mounts route module', 0.5);
  if (r.includes('game-server/src/api/controllers/') && r.endsWith('.ts')) addEdge(r.replace('/api/controllers/', '/routes/').replace('Controller.ts', '.routes.ts').toLowerCase(), r, 'calls', 'Route delegates to controller', 0.8);
  if (r.includes('frontend/src/store/') && r.endsWith('.ts')) addEdge('frontend/src/App.tsx', r, 'depends_on', 'Frontend app consumes shared state stores', 0.6);
}

const layerDefs = [
  ['layer:frontend-ui', 'Frontend UI', 'React components, pages, layouts, styles and assets for the browser game client.', r => r.startsWith('frontend/src/components/') || r.startsWith('frontend/src/pages/') || r.startsWith('frontend/src/router/') || r.startsWith('frontend/src/SASS/') || r.startsWith('frontend/public/assets/') || r === 'frontend/src/App.tsx' || r === 'frontend/src/main.tsx' || r === 'frontend/index.html'],
  ['layer:frontend-state-client-services', 'Frontend State and Client Services', 'Zustand stores, frontend hooks, helpers, browser persistence and WebSocket client integration.', r => r.startsWith('frontend/src/store/') || r.startsWith('frontend/src/hooks/') || r.startsWith('frontend/src/services/') || r.startsWith('frontend/src/helpers/') || r.startsWith('frontend/src/lib/') || r.startsWith('frontend/src/types/') || r.startsWith('frontend/src/constants/') || r === 'frontend/src/InitializingDataForNewGame.ts'],
  ['layer:backend-api', 'Backend API', 'Express app, server startup, middleware, routes, controllers and WebSocket protocol handling.', r => r.startsWith('game-server/src/api/') || r.startsWith('game-server/src/routes/') || r.startsWith('game-server/src/middleware/') || r.startsWith('game-server/src/ws/') || r === 'game-server/src/app.ts' || r === 'game-server/src/server.ts'],
  ['layer:backend-domain-services', 'Backend Domain Services', 'Game services, core managers, domain helpers and typed game models.', r => r.startsWith('game-server/src/services/') || r.startsWith('game-server/src/core/') || r.startsWith('game-server/src/domain/') || r.startsWith('game-server/src/types/') || r.startsWith('game-server/src/storage/')],
  ['layer:game-configuration-data', 'Game Configuration and Data', 'Static JSON data, gameplay configuration loaders, schemas, defaults and balance tables.', r => r.startsWith('game-server/src/config/') || r.startsWith('game-server/src/data/') || r.startsWith('game-server/data/')],
  ['layer:project-docs-tooling', 'Project Docs and Tooling', 'Package manifests, TypeScript/Vite/ESLint config and design or mechanics documentation.', r => !r.startsWith('frontend/src/') && !r.startsWith('frontend/public/assets/') && !r.startsWith('game-server/src/') && !r.startsWith('game-server/data/')]
];

const nodeByFile = new Map(nodes.filter(n => n.filePath).map(n => [n.filePath, n]));
const layers = layerDefs.map(([id, name, description, predicate]) => ({
  id,
  name,
  description,
  nodeIds: relFiles.filter(predicate).map(r => nodeByFile.get(r)?.id).filter(Boolean)
})).filter(l => l.nodeIds.length);

const tour = [
  {
    order: 1,
    title: 'Обзор проекта',
    description: 'Начните с структуры frontend и backend, чтобы увидеть границу между React-клиентом и Express/WebSocket сервером.',
    nodeIds: ['document:Server-Sturcture.txt', 'document:API.txt'].filter(id => nodes.some(n => n.id === id))
  },
  {
    order: 2,
    title: 'Запуск frontend',
    description: 'Проследите, как React-приложение монтируется и передает управление корневому компоненту.',
    nodeIds: ['file:frontend/src/main.tsx', 'file:frontend/src/App.tsx'].filter(id => nodes.some(n => n.id === id))
  },
  {
    order: 3,
    title: 'Состояние клиента',
    description: 'Изучите zustand stores, которые держат ресурсы, здания, карту, миссии и пользовательские настройки.',
    nodeIds: relFiles.filter(r => r.startsWith('frontend/src/store/') && r.endsWith('.ts')).slice(0, 8).map(idForRel)
  },
  {
    order: 4,
    title: 'Backend API',
    description: 'Посмотрите, как Express app соединяет middleware, routes, controllers и service layer.',
    nodeIds: ['file:game-server/src/app.ts', 'file:game-server/src/server.ts', 'endpoint:game-server/src/routes/index.ts'].filter(id => nodes.some(n => n.id === id))
  },
  {
    order: 5,
    title: 'Игровая доменная логика',
    description: 'Перейдите к services и core managers, где сосредоточены ресурсы, постройки, население, наука и профиль игрока.',
    nodeIds: relFiles.filter(r => r.startsWith('game-server/src/services/') || r.startsWith('game-server/src/core/')).slice(0, 10).map(idForRel)
  },
  {
    order: 6,
    title: 'Конфигурация механик',
    description: 'Завершите обход конфигурациями и JSON-данными, которые задают баланс игровых систем.',
    nodeIds: relFiles.filter(r => r.startsWith('game-server/src/config/') || r.startsWith('game-server/src/data/')).slice(0, 10).map(idForRel)
  }
].filter(step => step.nodeIds.length);

const uniqueNodes = Array.from(new Map(nodes.map(n => [n.id, n])).values());
const nodeIds = new Set(uniqueNodes.map(n => n.id));
const uniqueEdges = Array.from(new Map(edges
  .filter(e => nodeIds.has(e.source) && nodeIds.has(e.target) && e.source !== e.target)
  .map(e => [`${e.source}|${e.target}|${e.type}`, e])).values());

const graph = {
  version: '1.0.0',
  project: {
    name: 'myGame',
    languages: Array.from(new Set(scanFiles.map(f => f.language))).sort(),
    frameworks: ['React', 'Vite', 'Zustand', 'Express', 'WebSocket'],
    description: 'Браузерная стратегия с React/Vite frontend и TypeScript Express/WebSocket backend для игровых механик, ресурсов, зданий, науки, миссий и карты.',
    analyzedAt: new Date().toISOString(),
    gitCommitHash
  },
  nodes: uniqueNodes,
  edges: uniqueEdges,
  layers,
  tour
};

const scan = {
  projectName: graph.project.name,
  projectDescription: graph.project.description,
  languages: graph.project.languages,
  frameworks: graph.project.frameworks,
  files: scanFiles,
  complexity: scanFiles.length > 150 ? 'complex' : 'moderate',
  importMap: Object.fromEntries(relFiles.map(r => [r, uniqueEdges.filter(e => e.source === idForRel(r) && e.type === 'imports').map(e => e.target)])),
  filteredByIgnore: 0
};

fs.mkdirSync(intermediateDir, { recursive: true });
fs.writeFileSync(path.join(intermediateDir, 'scan-result.json'), JSON.stringify(scan, null, 2));
fs.writeFileSync(path.join(intermediateDir, 'assembled-graph.json'), JSON.stringify(graph, null, 2));
fs.writeFileSync(path.join(outDir, 'knowledge-graph.json'), JSON.stringify(graph, null, 2));
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify({
  lastAnalyzedAt: graph.project.analyzedAt,
  gitCommitHash,
  version: '1.0.0',
  analyzedFiles: scanFiles.length,
  generator: 'codex-fallback-no-pnpm'
}, null, 2));
fs.writeFileSync(path.join(outDir, 'config.json'), JSON.stringify({ outputLanguage: 'ru' }, null, 2));

const stats = {
  files: scanFiles.length,
  fileCategories: scanFiles.reduce((a, f) => (a[f.fileCategory] = (a[f.fileCategory] || 0) + 1, a), {}),
  nodes: uniqueNodes.length,
  nodeTypes: uniqueNodes.reduce((a, n) => (a[n.type] = (a[n.type] || 0) + 1, a), {}),
  edges: uniqueEdges.length,
  edgeTypes: uniqueEdges.reduce((a, e) => (a[e.type] = (a[e.type] || 0) + 1, a), {}),
  layers: layers.map(l => l.name),
  tourSteps: tour.length
};
fs.writeFileSync(path.join(intermediateDir, 'review.json'), JSON.stringify({ issues: [], warnings: ['Used fallback generator because pnpm is unavailable and plugin core is not built.'], stats }, null, 2));
console.log(JSON.stringify(stats, null, 2));

import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');

const filter = (src) => {
  return !/backup|\.bak$|\.env|node_modules|\.git/i.test(src);
};

cpSync('index.html', 'dist/index.html');

cpSync('src', 'dist/src', {
  recursive: true,
  filter
});

cpSync('public', 'dist', {
  recursive: true,
  filter
});

console.log('Static production files: dist/');
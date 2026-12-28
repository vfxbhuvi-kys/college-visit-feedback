// Runs the website on your own computer: DATABASE_URL=... ADMIN_PASSWORD=... npm start
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const api = require('./api');

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };
const root = path.join(__dirname, 'public');

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname.startsWith('/api/')) return api(req, res);
  const file = path.join(root, pathname === '/' ? 'index.html' : path.extname(pathname) ? pathname : `${pathname}.html`);
  if (!file.startsWith(root + path.sep)) return res.writeHead(404).end();
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(process.env.PORT || 3000, () => console.log(`http://localhost:${process.env.PORT || 3000}`));

import { createServer } from 'node:http';
import { httpServerHandler } from 'cloudflare:node';
import app from './src/app.js';

const server = createServer(app);

server.listen(4100);

export default httpServerHandler({ port: 4100 });
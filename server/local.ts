// Runs the family server on this computer, forgetting everything when it stops: node server/local.ts
import { createServer } from 'node:http';
import { memoryDatabase } from './sqlite.ts';
import { handle } from './worker.ts';

const port = Number(process.env.PORT ?? 4174);
const env = { DB: memoryDatabase() };
createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const reply = await handle(new Request(`http://localhost${request.url}`, {
    method: request.method,
    headers: request.headers as Record<string, string>,
    ...(request.method === 'POST' && { body: Buffer.concat(chunks) }),
  }), env);
  response.writeHead(reply.status, Object.fromEntries(reply.headers));
  response.end(await reply.text());
}).listen(port, () => console.log(`Family server on http://localhost:${port}`));

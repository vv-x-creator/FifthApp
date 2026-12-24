// Runs the family server on this computer, forgetting everything when it stops: node server/local.ts
import { createServer } from 'node:http';
import { memoryDatabase } from './sqlite.ts';
import { deliver } from './notify.ts';
import { handle, type Env } from './worker.ts';

const port = Number(process.env.PORT ?? 4174);
const env: Env = {
  DB: memoryDatabase(),
  // So that nobody has to be asked while trying things out.
  weather: async () => Response.json({ current: { temperature_2m: -4.6, weather_code: 73 } }),
  // Notifications aren't really sent from here.
  send: async (to) => {
    console.log(`Notification for ${String(to).slice(0, 60)}`);
    return new Response(null, { status: 201 });
  },
};
setInterval(() => void deliver(env), 60_000);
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

import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import app from './app.js';
import { connectDB } from './utils/db.js';
import { initSocket } from './socket.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

let desiredPort = parseInt(process.env.PORT,10) || 5000;
const server = http.createServer(app);
initSocket(server);

async function start(port, attempts=0){
  try {
    await connectDB();
    server.listen(port, () => console.log(`API listening on ${port}`));
  } catch(err){
    console.error('Startup error', err);
    process.exit(1);
  }
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    if (process.env.PORT) {
      console.error(`Configured PORT ${desiredPort} is in use.`);
      console.error('Set a different PORT env var or free the port.');
      process.exit(1);
    }
    const next = desiredPort + 1;
    console.warn(`Port ${desiredPort} in use, trying ${next}...`);
    desiredPort = next;
    setTimeout(()=> server.listen(desiredPort), 300);
  } else {
    console.error('Server error', err);
    process.exit(1);
  }
});

start(desiredPort);

import fs from 'node:fs';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';

function checkPortAvailability(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.unref();
    server.on('error', () => resolve(false));
    server.on('listening', () => {
      server.close();
      resolve(true);
    });

    server.listen(port);
  });
}

async function tryListeningPort(startPort: number): Promise<number> {
  let port = startPort;

  do {
    if (await checkPortAvailability(port)) {
      return port;
    }

    port += 1;
  } while (port <= 65535);

  throw new Error('No available port found between the start port and 65535');
}

function createServer(): http.Server | https.Server {
  const requestHandler: http.RequestListener = (req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
      });

      res.end(
        JSON.stringify({
          success: true,
          message: 'Welcome to Minoiya!',
        })
      );

      return;
    }

    res.writeHead(404, {
      'Content-Type': 'application/json',
    });

    res.end(
      JSON.stringify({
        success: false,
        message: 'Route not found',
      })
    );
  };

  if (process.env.ENABLE_HTTPS === 'true') {
    const keyFile = process.env.SSL_KEY_FILE;
    const certFile = process.env.SSL_CERT_FILE;

    if (!keyFile || !certFile) {
      throw new Error('SSL_KEY_FILE and SSL_CERT_FILE must be set when ENABLE_HTTPS=true');
    }

    const key = fs.readFileSync(keyFile);
    const cert = fs.readFileSync(certFile);

    return https.createServer({ key, cert }, requestHandler);
  }

  return http.createServer(requestHandler);
}

async function bootstrap(): Promise<void> {
  const startPort = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const chosenPort = await tryListeningPort(startPort);

  const server = createServer();

  server.listen(chosenPort, () => {
    console.log(`Application started on port ${chosenPort}`);
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);

    server.close((error) => {
      if (error) {
        console.error('Error during server shutdown:', error);
        process.exitCode = 1;
        return;
      }

      console.log('HTTP server closed successfully.');
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

void bootstrap();

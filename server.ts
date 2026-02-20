import { createServer } from "http";
import { parse } from "url";
import next from "next";
import { initSocketServer } from "./src/lib/socket-server";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOST || "0.0.0.0";
const port = parseInt(process.env.PORT || "3070", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url!, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error("Error handling request:", req.url, err);
      res.statusCode = 500;
      res.end("Internal server error");
    }
  });

  initSocketServer(httpServer);

  httpServer.listen(port, hostname, () => {
    console.log(`\n  Mexican Train Dominoes`);
    console.log(`  ─────────────────────────────────────`);
    console.log(`  Local:    http://localhost:${port}`);
    if (hostname === "0.0.0.0") {
      console.log(`  Network:  http://<your-ip>:${port}`);
      console.log(`  Tailscale: http://<tailscale-ip>:${port}`);
    }
    console.log(`  ─────────────────────────────────────\n`);
  });
});

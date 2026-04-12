import serverless from "serverless-http";
import express from "express";
import { createServer } from "http";
import { registerRoutes } from "../../server/routes";

let cachedHandler: any;

const getHandler = async () => {
  if (!cachedHandler) {
    const app = express();
    const httpServer = createServer(app);

    await registerRoutes(httpServer, app);

    app.use((err: any, _req: any, res: any, _next: any) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";
      res.status(status).json({ message });
    });

    cachedHandler = serverless(app);
  }
  return cachedHandler;
};

export const handler = async (event: any, context: any) => {
  const fn = await getHandler();
  return fn(event, context);
};

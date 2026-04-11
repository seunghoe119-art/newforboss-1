import serverless from "serverless-http";
import { createApp } from "../../server/index";

let cachedHandler: any;

const getHandler = async () => {
  if (!cachedHandler) {
    const { app } = await createApp();
    cachedHandler = serverless(app);
  }
  return cachedHandler;
};

export const handler = async (event: any, context: any) => {
  const fn = await getHandler();
  return fn(event, context);
};

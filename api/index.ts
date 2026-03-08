import { createApp } from "../server/index";

let appInstance: any = null;

async function initializeApp() {
  if (!appInstance) {
    const { app } = await createApp();
    appInstance = app;
  }
  return appInstance;
}

export default async (req: any, res: any) => {
  try {
    const app = await initializeApp();
    // Express app's request handler must be called within a promise
    return new Promise((resolve, reject) => {
      app(req, res, (err: any) => {
        if (err) {
          console.error("Express error:", err);
          reject(err);
        } else {
          resolve(undefined);
        }
      });
    });
  } catch (error) {
    console.error("Function error:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

import { app } from "./app";
import { env } from "./config/env";
import { startBackgroundJobs } from "./jobs";

app.listen(env.port, () => {
  console.log(`API listening on port ${env.port}`);
  startBackgroundJobs();
});

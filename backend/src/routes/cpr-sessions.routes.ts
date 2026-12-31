import { Router } from "express";

import { CprSessionsController } from "@/controllers";
import { tryCatchWrapper } from "@/middlewares";

export const CprSessionsRouter = Router();

CprSessionsRouter.post("/", tryCatchWrapper(CprSessionsController.create));

CprSessionsRouter.get(
  "/:publicId/claim",
  tryCatchWrapper(CprSessionsController.getClaim),
);
CprSessionsRouter.post(
  "/:publicId/claim",
  tryCatchWrapper(CprSessionsController.claim),
);

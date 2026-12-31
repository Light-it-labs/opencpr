import { logger } from "@/config";

import { Sentry } from "../../config/sentry";
import { EMAIL_QUEUE_NAME } from "../queue/config";
import {
  EMAIL_JOB_KINDS,
  emailQueue,
  SendEmailJobParams,
} from "../queue/queue.service";

export const EmailService = {
  sendResults: async (params: SendEmailJobParams) => {
    try {
      await emailQueue.add(EMAIL_QUEUE_NAME, {
        kind: EMAIL_JOB_KINDS.results,
        ...params,
      });
    } catch (error) {
      logger.error("Error sending email:", error);
      Sentry.captureException(error);
    }
  },
};

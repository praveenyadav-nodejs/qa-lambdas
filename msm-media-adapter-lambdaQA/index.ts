import type { SQSEvent } from 'aws-lambda';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';

const lambdaClient = new LambdaClient({
  region: process.env.AWS_REGION || 'us-east-1',
});

const requiredEnv = [
  'MEDIA_HANDLER_LAMBDA_NAME',
  'MSM_BACKEND_URL',
  'LAMBDA_USER_NAME',
  'LAMBDA_PASSWORD',
] as const;

type DirectJob = {
  mediaId?: string | number;
  mediaID?: string | number;
  bucket?: string;
  key?: string;
  colorise?: boolean;
  isBlackAndWhite?: boolean;
  isBlackAndWhiteImage?: boolean;
  memoryId?: string | number;
  memoryID?: string | number;
  destinationBucketName?: string;
  Records?: unknown;
};

type AdapterEvent = SQSEvent | DirectJob;

type HandlerInput = {
  bucket?: string;
  key?: string;
  mediaID?: string | number;
  colorise: boolean;
  isBlackAndWhite: boolean;
  isBlackAndWhiteImage: boolean;
  memoryID?: string | number;
  destinationBucketName?: string;
};

type AcceptedJob = {
  bucket: string;
  key: string;
  mediaID: string | number;
  colorise: boolean;
  isBlackAndWhite: boolean;
  isBlackAndWhiteImage: boolean;
  memoryID: string | number;
  destinationBucketName: string;
};

type MediaHandlerResult = {
  statusCode?: number;
  body?: string;
};

type ProcessingResult =
  | {
      status: 'success';
      mediaId: string | number;
      thumbnails: Record<string, string>;
      originalImageUrl: string;
      mediaName: string;
    }
  | {
      status: 'failure';
      mediaId: string | number;
      reason: string;
    };

type DryRunResult = {
  dryRun: true;
  wouldInvoke: string;
  handlerInput: AcceptedJob;
};

const isDryRun = (): boolean => process.env.DRY_RUN === 'true';

const assertConfig = (): void => {
  const missing = requiredEnv.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing env vars: ${missing.join(', ')}`);
  }
};

const parseJobFromEvent = (event: AdapterEvent): DirectJob => {
  const records = (event as SQSEvent).Records;
  if (event && Array.isArray(records) && records[0]) {
    const record = records[0];
    if (!record.body) {
      throw new Error('SQS record is missing body');
    }
    return JSON.parse(record.body) as DirectJob;
  }

  const directJob = event as DirectJob;
  if (directJob && directJob.mediaId && directJob.bucket && directJob.key) {
    return directJob;
  }

  throw new Error(
    'Unsupported event. Use a dummy SQS Records payload or a direct { mediaId, bucket, key, memoryId, destinationBucketName } job.',
  );
};

const toHandlerInput = (job: DirectJob): HandlerInput => ({
  bucket: job.bucket,
  key: job.key,
  mediaID: job.mediaID ?? job.mediaId,
  colorise: job.colorise === true,
  // Nest currently sends isBlackAndWhite; mediaHandlerQA reads isBlackAndWhiteImage.
  isBlackAndWhite: job.isBlackAndWhite === true,
  isBlackAndWhiteImage: job.isBlackAndWhiteImage === true || job.isBlackAndWhite === true,
  memoryID: job.memoryID ?? job.memoryId,
  destinationBucketName: job.destinationBucketName,
});

function assertJob(input: HandlerInput): asserts input is AcceptedJob {
  const missing: string[] = [];
  if (!input.bucket) missing.push('bucket');
  if (!input.key) missing.push('key');
  if (!input.mediaID) missing.push('mediaID');
  if (input.memoryID === undefined || input.memoryID === null) {
    missing.push('memoryID');
  }
  if (!input.destinationBucketName) missing.push('destinationBucketName');
  if (missing.length > 0) {
    throw new Error(`Job is missing: ${missing.join(', ')}`);
  }
}

const safeParseErrorMessage = (rawBody: string | undefined): string => {
  if (!rawBody) {
    return 'Lambda returned a non-200 status with no error body';
  }
  try {
    const parsed: unknown = JSON.parse(rawBody);
    return typeof parsed === 'string' ? parsed : rawBody;
  } catch {
    return rawBody;
  }
};

const mapLambdaResultToProcessingResult = (
  mediaId: string | number,
  lambdaResult: MediaHandlerResult,
): ProcessingResult => {
  if (lambdaResult.statusCode !== 200) {
    return {
      status: 'failure',
      mediaId,
      reason: safeParseErrorMessage(lambdaResult.body),
    };
  }

  let body: {
    contentType?: string;
    originalImageUrl?: string;
    thumbUrl?: unknown;
  };
  try {
    body = JSON.parse(lambdaResult.body ?? '') as typeof body;
  } catch {
    return {
      status: 'failure',
      mediaId,
      reason: 'Lambda returned a 200 response with an invalid JSON body',
    };
  }

  if (body.contentType !== 'image') {
    return {
      status: 'failure',
      mediaId,
      reason: `Unsupported content type from Lambda: ${body.contentType}`,
    };
  }

  if (!body.originalImageUrl || !Array.isArray(body.thumbUrl)) {
    return {
      status: 'failure',
      mediaId,
      reason: 'Lambda returned a 200 response missing thumbnail data',
    };
  }

  const thumbnails: Record<string, string> = {};
  for (const entry of body.thumbUrl) {
    Object.assign(thumbnails, entry);
  }

  return {
    status: 'success',
    mediaId,
    thumbnails,
    originalImageUrl: body.originalImageUrl,
    mediaName: `${mediaId}.jpg`,
  };
};

const invokeMediaHandler = async (input: AcceptedJob): Promise<MediaHandlerResult> => {
  const functionName = process.env.MEDIA_HANDLER_LAMBDA_NAME;
  const payload = JSON.stringify(JSON.stringify(input));

  const response = await lambdaClient.send(
    new InvokeCommand({ FunctionName: functionName, Payload: payload }),
  );

  const rawPayload = response.Payload ? Buffer.from(response.Payload).toString('utf-8') : '';

  if (response.FunctionError) {
    let errorMessage = response.FunctionError;
    try {
      const parsed = JSON.parse(rawPayload) as { errorMessage?: string };
      if (parsed.errorMessage) errorMessage = parsed.errorMessage;
    } catch {
      if (rawPayload) errorMessage = rawPayload;
    }
    throw new Error(`mediaHandlerQA ${response.FunctionError}: ${errorMessage}`);
  }

  if (!rawPayload) {
    throw new Error('mediaHandlerQA returned an empty response');
  }

  return JSON.parse(rawPayload) as MediaHandlerResult;
};

const postProcessingResult = async (result: ProcessingResult): Promise<string> => {
  const baseUrl = (process.env.MSM_BACKEND_URL as string).replace(/\/$/, '');
  const url = `${baseUrl}/media/processing-result`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      username: process.env.LAMBDA_USER_NAME as string,
      password: process.env.LAMBDA_PASSWORD as string,
    },
    body: JSON.stringify(result),
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `POST /media/processing-result failed: HTTP ${response.status} ${responseText}`,
    );
  }

  return responseText;
};

const processJob = async (job: DirectJob): Promise<DryRunResult | ProcessingResult> => {
  const input = toHandlerInput(job);
  assertJob(input);

  console.log(
    JSON.stringify({
      msg: 'adapter job accepted',
      dryRun: isDryRun(),
      mediaID: input.mediaID,
      bucket: input.bucket,
      key: input.key,
      memoryID: input.memoryID,
      destinationBucketName: input.destinationBucketName,
    }),
  );

  if (isDryRun()) {
    return {
      dryRun: true,
      wouldInvoke: process.env.MEDIA_HANDLER_LAMBDA_NAME as string,
      handlerInput: input,
    };
  }

  const lambdaResult = await invokeMediaHandler(input);
  console.log(
    JSON.stringify({
      msg: 'mediaHandlerQA returned',
      mediaID: input.mediaID,
      statusCode: lambdaResult.statusCode,
    }),
  );

  const processingResult = mapLambdaResultToProcessingResult(input.mediaID, lambdaResult);
  const callbackResponse = await postProcessingResult(processingResult);
  console.log(
    JSON.stringify({
      msg: 'processing-result posted',
      mediaID: input.mediaID,
      status: processingResult.status,
      callbackResponse,
    }),
  );

  return processingResult;
};

export const handler = async (
  event: AdapterEvent,
): Promise<DryRunResult | ProcessingResult> => {
  assertConfig();

  if (Array.isArray(event.Records) && event.Records.length > 1) {
    throw new Error(
      `Adapter received ${event.Records.length} SQS records. Set the event source batch size to 1 until this is verified.`,
    );
  }

  const job = parseJobFromEvent(event);
  return processJob(job);
};

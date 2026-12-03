import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  GlacierClient,
  UploadArchiveCommand,
  type UploadArchiveCommandInput,
} from "@aws-sdk/client-glacier";

const S3 = new S3Client({
  region: "us-east-1",
});

const glacier = new GlacierClient({});

function getS3Url(fileName: string, Bucket: string) {
  const bucketNameArray = Bucket.split("/");
  return `https://${bucketNameArray[0]}.s3.amazonaws.com/${bucketNameArray[1]}/${bucketNameArray[2]}/${bucketNameArray[3]}/${fileName}`;
}

async function fetchDataFromS3(params: { Bucket: string; Key: string }) {
  let result;
  try {
    const output = await S3.send(new GetObjectCommand(params));
    const body = output.Body
      ? Buffer.from(await output.Body.transformToByteArray())
      : undefined;
    result = {
      ...output,
      Body: body,
    };
    console.log("Data returned from s3.GetObject:", result);
    return result;
  } catch (error) {
    console.log("error occurred in fetchDataFromS3");
    console.log((error as Error).stack);
    throw error;
  }
}

async function putDataInS3(params: {
  Body: Buffer;
  Bucket: string;
  ContentType?: string;
  Key: string;
}) {
  try {
    await S3.send(new PutObjectCommand(params));
    console.log(`Object stored in S3 bucket ${params.Bucket}`);
  } catch (ex) {
    console.error("Error Occurred in S3Utils.putDataInS3");
    console.log((ex as { stackTrace?: unknown }).stackTrace);
    throw new Error(String(ex));
  }
  return getS3Url(params.Key, params.Bucket);
}

async function putDataInGlacier(glacierParams: UploadArchiveCommandInput) {
  try {
    const result = await glacier.send(new UploadArchiveCommand(glacierParams));
    console.log("Object stored in Glacier");
    return result;
  } catch (ex) {
    console.error("Error Occured in S3Utils.putDataInGlacier");
    console.log((ex as { stackTrace?: unknown }).stackTrace);
    throw new Error(String(ex));
  }
}

export { putDataInGlacier, putDataInS3, fetchDataFromS3 };

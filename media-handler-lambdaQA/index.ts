import { fetchDataFromS3 } from "./utils/S3Util";
import { createAndUploadThumbnails } from "./services/ImageAndPdfUploadUseCase";
import { processAudio } from "./services/AudioUpload";

type MediaEvent = {
  bucket: string;
  key: string;
  mediaID: string | number;
  colorise: boolean;
  isBlackAndWhiteImage: boolean;
  memoryID: string | number;
  destinationBucketName: string;
};

async function processMedia(
  Bucket: string,
  Key: string,
  mediaID: string | number,
  colorise: boolean,
  isBlackAndWhiteImage: boolean,
  memoryID: string | number,
  destinationBucketName: string,
) {
  const fileName = Key.split(".")[0];
  const fileExtension = Key.split(".")[1];
  const localMediaId = mediaID;
  let response;
  try {
    const params = {
      Bucket,
      Key,
    };
    console.log(`Fetching media from S3, with File Name :${Key}`);
    const fileData = await fetchDataFromS3(params);

    const fileContentType = fileData.ContentType as string;

    if (fileContentType.includes("image") || fileContentType.includes("pdf")) {
      console.log(
        "processMedia : Media Type is Image/Pdf, starting thumbnail conversion",
      );
      response = await createAndUploadThumbnails(
        fileData as { Body: Buffer },
        fileContentType,
        localMediaId,
        colorise,
        isBlackAndWhiteImage,
        memoryID,
        destinationBucketName,
      );
    } else if (fileContentType.includes("audio")) {
      console.log(
        "processMedia : Media Type is audio, starting audio processing",
      );
      response = await processAudio(
        fileData as { Body: Buffer },
        fileName,
        fileExtension,
        localMediaId,
      );
    }
  } catch (error) {
    console.log(
      "Error occurred in processMedia of media processor lambda::",
      (error as Error).stack,
    );
    throw new Error(String(error));
  }
  return response;
}

export const handler = async (event: string) => {
  let result;
  try {
    const eventParams = JSON.parse(event) as MediaEvent;
    console.log("Calling processMedia with event params: ", eventParams);
    result = await processMedia(
      eventParams.bucket,
      eventParams.key,
      eventParams.mediaID,
      eventParams.colorise,
      eventParams.isBlackAndWhiteImage,
      eventParams.memoryID,
      eventParams.destinationBucketName,
    );
  } catch (ex) {
    const response = {
      statusCode: 500,
      body: JSON.stringify((ex as Error).message),
    };
    return response;
  }
  const response = {
    statusCode: 200,
    body: JSON.stringify(result),
  };
  return response;
};
